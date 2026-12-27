/**
 * Safely serializes data to JSON for embedding within <script type="application/ld+json">.
 * Escapes HTML-sensitive and JS-sensitive characters (<, >, &, U+2028, U+2029) as Unicode escapes
 * so the payload cannot terminate the script block or inject HTML, while remaining fully valid JSON.
 */
export function safeJsonLd(data: unknown): string {
  const json = JSON.stringify(data);
  return json
    .replace(/[<>&]/g, (char) => {
      switch (char) {
        case '<':
          return '\\u003c';
        case '>':
          return '\\u003e';
        case '&':
          return '\\u0026';
        default:
          return char;
      }
    })
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
