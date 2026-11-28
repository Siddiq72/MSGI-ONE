-- =========================================================================
-- MSGI One: Comprehensive Chat & Cohort Group RLS + Direct Conversation Fix
-- Run this script in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/snerwhhopitvdzcnylsg/sql
-- =========================================================================

-- 1. Enable RLS on conversations, conversation_participants, and messages
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- 2. Dynamically drop ALL existing policies on these three tables to eliminate
-- any legacy recursive policies regardless of what they were named.
DO $$
DECLARE
    pol record;
BEGIN
    FOR pol IN
        SELECT policyname, tablename
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN ('conversations', 'conversation_participants', 'messages')
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, pol.tablename);
    END LOOP;
END $$;

-- 3. Create a non-recursive SECURITY DEFINER helper function to check participation
CREATE OR REPLACE FUNCTION public.is_conversation_participant(_conversation_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_participants
    WHERE conversation_id = _conversation_id AND user_id = _user_id
  );
$$;

-- 4. Clean Non-Recursive Policies on public.conversations
-- (a) SELECT: View cohort groups, conversations you created, or conversations you participate in
CREATE POLICY "conversations_select_policy"
ON public.conversations
FOR SELECT
TO authenticated
USING (
  type = 'group'
  OR created_by = auth.uid()
  OR public.is_conversation_participant(id, auth.uid())
);

-- (b) INSERT: Authenticated users can create conversations where created_by is their uid
CREATE POLICY "conversations_insert_policy"
ON public.conversations
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = created_by
);

-- 5. Clean Non-Recursive Policies on public.conversation_participants
-- (a) SELECT: View own participation rows, or participants of public groups, or participants of shared rooms
CREATE POLICY "conversation_participants_select_policy"
ON public.conversation_participants
FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = conversation_id AND c.type = 'group'
  )
  OR public.is_conversation_participant(conversation_id, auth.uid())
);

-- (b) INSERT: Insert oneself into any group conversation, or when creating a conversation
CREATE POLICY "conversation_participants_insert_policy"
ON public.conversation_participants
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = conversation_id AND c.created_by = auth.uid()
  )
);

-- 6. Clean Non-Recursive Policies on public.messages
-- (a) SELECT: View messages for cohort groups OR direct conversations you belong to
CREATE POLICY "messages_select_policy"
ON public.messages
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = conversation_id AND c.type = 'group'
  )
  OR public.is_conversation_participant(conversation_id, auth.uid())
);

-- (b) INSERT: Send messages with sender_id = auth.uid() into groups or conversations you belong to
CREATE POLICY "messages_insert_policy"
ON public.messages
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = sender_id
  AND (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.type = 'group'
    )
    OR public.is_conversation_participant(conversation_id, auth.uid())
  )
);

-- 7. Atomic Direct Conversation Generator (SECURITY DEFINER RPC)
CREATE OR REPLACE FUNCTION public.get_or_create_direct_conversation(target_user_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_conv_id uuid;
  v_res json;
BEGIN
  -- Look for existing direct conversation shared by both users
  SELECT cp1.conversation_id INTO v_conv_id
  FROM conversation_participants cp1
  JOIN conversation_participants cp2 ON cp1.conversation_id = cp2.conversation_id
  JOIN conversations c ON c.id = cp1.conversation_id
  WHERE cp1.user_id = auth.uid()
    AND cp2.user_id = target_user_id
    AND c.type = 'direct'
  LIMIT 1;

  -- Create one atomically if not found
  IF v_conv_id IS NULL THEN
    INSERT INTO conversations (type, created_by)
    VALUES ('direct', auth.uid())
    RETURNING id INTO v_conv_id;

    INSERT INTO conversation_participants (conversation_id, user_id, role, joined_at)
    VALUES 
      (v_conv_id, auth.uid(), 'member', now()),
      (v_conv_id, target_user_id, 'member', now())
    ON CONFLICT DO NOTHING;
  END IF;

  SELECT json_build_object(
    'id', c.id,
    'type', c.type,
    'created_by', c.created_by,
    'created_at', c.created_at
  ) INTO v_res
  FROM conversations c
  WHERE c.id = v_conv_id;

  RETURN v_res;
END;
$$;

-- 8. Ensure messages table is published in Supabase Realtime publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;
END $$;
