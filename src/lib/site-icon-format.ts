// Shared by the settings schema and the public icon endpoint. SVG presets
// remain inline and are never served as standalone documents.
export const embeddedIcon =
  /^data:(image\/(?:png|jpeg|webp|gif|x-icon|vnd\.microsoft\.icon));base64,([a-zA-Z0-9+/]+={0,2})$/i;

export function validSiteIcon(value: string) {
  if (value.length <= 200) return true;
  const maxBytes = 500 * 1024;
  if (value.length > 4 * Math.ceil(maxBytes / 3) + 64) return false;
  const data = embeddedIcon.exec(value)?.[2];
  return (
    !!data &&
    data.length % 4 === 0 &&
    data.length * 0.75 -
      (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0) <=
      maxBytes
  );
}
