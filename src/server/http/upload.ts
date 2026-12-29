import { LIMITS } from '@/shared/product';
import { ApiError, tooLarge } from './errors';

/** The file in an upload form. */
export async function uploadedFile(request: Request): Promise<File> {
  // Refused before reading the body. The form wrapping adds a little to the file's own size.
  if (Number(request.headers.get('content-length') ?? 0) > LIMITS.importBytes + 64 * 1024) throw tooLarge('Files can be up to 4 MB.');
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) throw new ApiError(400, 'no_file', 'Choose a file to import.');
  return file;
}
