import { requireUserId } from './api';
import { supabase } from './supabase';

const BUCKET = 'avatars';

/** Crops the centre square of the picture into a small JPEG. */
const toSquareJpeg = async (source: Blob): Promise<Blob> => {
  const url = URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unreadable image'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 150;
    const side = Math.min(img.width, img.height);
    canvas.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 150, 150);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Image encoding failed'))), 'image/jpeg', 0.85),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
};

const store = async (jpeg: Blob): Promise<string> => {
  const userId = await requireUserId();
  const files = supabase.storage.from(BUCKET);
  const path = `${userId}/${crypto.randomUUID()}.jpg`;

  const { error: uploadError } = await files.upload(path, jpeg, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (uploadError) throw uploadError;

  // Only the short URL goes into the account: this metadata travels in every request's token
  const url = files.getPublicUrl(path).data.publicUrl;
  const { error } = await supabase.auth.updateUser({ data: { avatar_url: url } });
  if (error) {
    await files.remove([path]);
    throw error;
  }

  const { data: existing } = await files.list(userId);
  const old = (existing ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== path);
  if (old.length > 0) await files.remove(old);
  await supabase.auth.refreshSession();
  return url;
};

export const uploadAvatar = async (file: File): Promise<string> => store(await toSquareJpeg(file));

export const isEmbeddedAvatar = (url: string | undefined): boolean => Boolean(url?.startsWith('data:'));

let migration: Promise<string> | null = null;

/** Moves a photo that an older version embedded in the token to file storage. Runs once at a time. */
export const migrateEmbeddedAvatar = (dataUrl: string): Promise<string> => {
  const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0));
  migration ??= store(new Blob([bytes], { type: 'image/jpeg' })).finally(() => {
    migration = null;
  });
  return migration;
};

export const removeStoredAvatars = async (userId: string): Promise<void> => {
  const files = supabase.storage.from(BUCKET);
  const { data, error } = await files.list(userId);
  if (error) throw error;
  if (data.length === 0) return;
  const { error: removeError } = await files.remove(data.map((f) => `${userId}/${f.name}`));
  if (removeError) throw removeError;
};
