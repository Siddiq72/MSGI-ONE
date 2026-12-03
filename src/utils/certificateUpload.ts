import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { supabase } from '@/lib/supabase';

export type CertificateFileType = 'image' | 'pdf';

export interface PickedCertificateAsset {
  uri: string;
  name: string;
  mimeType: string;
  fileType: CertificateFileType;
  base64?: string | null;
}

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const BUCKET_NAME = 'degree-certificates';

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').replace(/[\r\n\s=]/g, '');
  const len = clean.length;
  const byteLength = Math.floor((len * 3) / 4);
  const bytes = new Uint8Array(byteLength);

  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const enc1 = BASE64_CHARS.indexOf(clean.charAt(i));
    const enc2 = BASE64_CHARS.indexOf(clean.charAt(i + 1));
    const enc3 = i + 2 < len ? BASE64_CHARS.indexOf(clean.charAt(i + 2)) : -1;
    const enc4 = i + 3 < len ? BASE64_CHARS.indexOf(clean.charAt(i + 3)) : -1;

    if (enc1 < 0 || enc2 < 0) break;

    bytes[p++] = (enc1 << 2) | (enc2 >> 4);
    if (enc3 >= 0) {
      bytes[p++] = ((enc2 & 15) << 4) | (enc3 >> 2);
    }
    if (enc4 >= 0) {
      bytes[p++] = ((enc3 & 3) << 6) | enc4;
    }
  }

  return bytes.subarray(0, p);
}

function normalizeMimeType(asset: PickedCertificateAsset): {
  ext: 'jpg' | 'png' | 'webp' | 'pdf';
  contentType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
} {
  if (asset.fileType === 'pdf' || asset.mimeType === 'application/pdf') {
    return { ext: 'pdf', contentType: 'application/pdf' };
  }

  const lowerMime = asset.mimeType?.toLowerCase() || '';
  const lowerName = asset.name?.toLowerCase() || '';

  if (lowerMime.includes('png') || lowerName.endsWith('.png')) {
    return { ext: 'png', contentType: 'image/png' };
  }
  if (lowerMime.includes('webp') || lowerName.endsWith('.webp')) {
    return { ext: 'webp', contentType: 'image/webp' };
  }
  return { ext: 'jpg', contentType: 'image/jpeg' };
}

async function readAssetArrayBuffer(asset: PickedCertificateAsset): Promise<ArrayBuffer> {
  // 1. On iOS/Android, read local file bytes directly via Expo SDK 58 File API
  //    (avoids React Native fetch(file://).blob() 0-byte upload bug).
  if (Platform.OS !== 'web') {
    try {
      const file = new File(asset.uri);
      const buffer = await file.arrayBuffer();
      if (buffer && buffer.byteLength > 0) {
        return buffer;
      }
    } catch (fileErr) {
      console.warn('Expo File.arrayBuffer() failed, falling back:', fileErr);
    }

    if (asset.base64) {
      const decoded = decodeBase64ToUint8Array(asset.base64);
      if (decoded.byteLength > 0) {
        return decoded.slice().buffer;
      }
    }
  }

  // 2. Web or fallback URI fetch
  const response = await fetch(asset.uri);
  const fetchedBuffer = await response.arrayBuffer();
  if (fetchedBuffer && fetchedBuffer.byteLength > 0) {
    return fetchedBuffer;
  }

  if (asset.base64) {
    const decoded = decodeBase64ToUint8Array(asset.base64);
    if (decoded.byteLength > 0) {
      return decoded.slice().buffer;
    }
  }

  throw new Error(
    'Unable to read certificate file contents (0 bytes). Please re-select the image or PDF.'
  );
}

function normalizeStoragePath(pathOrUrl: string): string {
  const trimmed = pathOrUrl.trim();
  const storageUrlMatch = trimmed.match(
    /\/storage\/v1\/object\/(?:public|sign|authenticated)\/degree-certificates\/([^?]+)/i
  );
  if (storageUrlMatch?.[1]) {
    return decodeURIComponent(storageUrlMatch[1]).replace(/^\/+/, '');
  }

  return trimmed
    .replace(/^\/+/, '')
    .replace(/^public\/degree-certificates\//i, '')
    .replace(/^degree-certificates\//i, '');
}

export async function pickDegreeCertificateImage(): Promise<PickedCertificateAsset | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.9,
    base64: true,
  });

  if (result.canceled || !result.assets?.length) {
    return null;
  }

  const asset = result.assets[0];
  if (asset.fileSize && asset.fileSize > MAX_FILE_SIZE_BYTES) {
    throw new Error('Selected image exceeds the 10 MB size limit.');
  }

  const rawExt = asset.uri.split('.').pop()?.toLowerCase();
  const ext = rawExt === 'png' || rawExt === 'webp' ? rawExt : 'jpg';
  const mimeType =
    asset.mimeType ||
    (ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg');

  return {
    uri: asset.uri,
    name: asset.fileName || `degree-certificate.${ext}`,
    mimeType,
    fileType: 'image',
    base64: asset.base64 ?? null,
  };
}

export async function pickDegreeCertificatePdf(): Promise<PickedCertificateAsset | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets?.length) {
    return null;
  }

  const asset = result.assets[0];
  if (asset.size && asset.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('Selected document exceeds the 10 MB size limit.');
  }

  const lowerName = asset.name.toLowerCase();
  const isPdf =
    asset.mimeType === 'application/pdf' || lowerName.endsWith('.pdf');

  return {
    uri: asset.uri,
    name: asset.name || (isPdf ? 'degree-certificate.pdf' : 'degree-certificate.jpg'),
    mimeType: asset.mimeType || (isPdf ? 'application/pdf' : 'image/jpeg'),
    fileType: isPdf ? 'pdf' : 'image',
  };
}

/**
 * Uploads a Degree Certificate image or PDF to the private `degree-certificates`
 * Supabase Storage bucket and updates the user's `public.profiles` row.
 */
export async function uploadDegreeCertificate(
  userId: string,
  asset: PickedCertificateAsset
): Promise<{ storagePath: string; fileType: CertificateFileType }> {
  const arrayBuffer = await readAssetArrayBuffer(asset);
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    throw new Error(
      'Selected certificate file is empty (0 bytes). Please pick a valid image or PDF.'
    );
  }

  const { ext, contentType } = normalizeMimeType(asset);
  const storagePath = `${userId}/degree-certificate-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(storagePath, arrayBuffer, {
      contentType,
      upsert: true,
    });

  if (uploadError) {
    console.error('Degree certificate upload error:', uploadError);
    throw new Error(uploadError.message);
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update({
      degree_certificate_url: storagePath,
      degree_certificate_type: asset.fileType,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  if (updateError) {
    console.error('Profile degree_certificate_url update error:', updateError);
    throw new Error(updateError.message);
  }

  return { storagePath, fileType: asset.fileType };
}

export async function getDegreeCertificateSignedUrl(
  pathOrUrl: string
): Promise<string> {
  const trimmed = pathOrUrl?.trim();
  if (!trimmed) {
    throw new Error('No certificate path found for this user.');
  }

  // Return external non-Supabase URLs untouched
  if (
    /^https?:\/\//i.test(trimmed) &&
    !/\/storage\/v1\/object\//i.test(trimmed)
  ) {
    return trimmed;
  }

  const cleanPath = normalizeStoragePath(trimmed);
  if (!cleanPath) {
    throw new Error('Invalid certificate storage path.');
  }

  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrl(cleanPath, 3600);

  if (error || !data?.signedUrl) {
    console.error('Error generating signed URL for certificate:', {
      cleanPath,
      error,
    });
    throw new Error(
      error?.message || 'Unable to generate certificate preview URL.'
    );
  }

  if (data.signedUrl.startsWith('/')) {
    const baseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
    if (baseUrl) {
      return `${baseUrl}/storage/v1${data.signedUrl}`;
    }
  }

  return data.signedUrl;
}
