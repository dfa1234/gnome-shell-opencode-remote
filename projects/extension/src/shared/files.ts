import Gio from 'gi://Gio';

Gio._promisify(Gio.File.prototype, 'load_contents_async');

export async function readText(
  file: Gio.File,
  cancellable: Gio.Cancellable | null,
): Promise<string> {
  const [contents] = await file.load_contents_async(cancellable);
  return new TextDecoder().decode(contents);
}
