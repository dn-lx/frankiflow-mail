/**
 * Inline CSS that may stay in signatures and in the user's own mail text: font size, colour and
 * simple text styling. Everything else (url(), expression(), positioning, unknown properties) is
 * dropped, so a style attribute cannot load anything or change the layout.
 */

const NAMED_SIZE = '(?:xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large)';
const LENGTH = String.raw`\d{1,3}(?:\.\d{1,2})?(?:px|pt|em|rem|%)`;
const COLOR = String.raw`(?:#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})`;

const RULES: Record<string, RegExp> = {
  'font-size': new RegExp(`^(?:${NAMED_SIZE}|${LENGTH})$`, 'i'),
  color: new RegExp(`^${COLOR}$`, 'i'),
  'font-weight': /^(?:normal|bold|bolder|lighter|[1-9]00)$/i,
  'font-style': /^(?:normal|italic)$/i,
  'text-decoration': /^(?:none|underline|line-through)$/i,
  'font-family': /^[\w\s,'"-]{1,100}$/,
};

/** Returns the allowed declarations of a style attribute, or '' when none are left. */
export function filterStyle(style: string): string {
  const kept: string[] = [];
  for (const declaration of style.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 1) continue;
    const prop = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration.slice(colon + 1).trim().replace(/\s*!important$/i, '');
    const rule = RULES[prop];
    if (rule && rule.test(value)) kept.push(`${prop}: ${value}`);
  }
  return kept.join('; ');
}
