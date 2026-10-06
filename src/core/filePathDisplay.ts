export interface FilePathDisplay { path: string; basename: string; markedCharacters: number }

/** Display only a fixed set of format characters. Never use this as a file key. */
export function filePathDisplay(rawPath: string): FilePathDisplay {
  let markedCharacters = 0;
  const path = rawPath.replace(/[\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g, character => {
    markedCharacters++;
    return `\\u${character.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
  });
  return { path, basename: path.split('/').at(-1) ?? '', markedCharacters };
}
