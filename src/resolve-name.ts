interface NamedItem {
  id: number;
  name: string;
}

export function resolveName(kind: 'Client' | 'Tag', input: string, items: NamedItem[]): string {
  const target = input.toLowerCase();
  const matches = items.filter((item) => item.name.toLowerCase() === target);

  if (matches.length === 0) {
    throw new Error(`${kind} "${input}" not found.`);
  }

  const noun = kind.toLowerCase();
  // JSON numbers can round to a different ID. Never use or suggest a rounded ID.
  if (matches.some(({ id }) => !Number.isSafeInteger(id) || id < 1)) {
    throw new Error(`Cannot safely resolve the ${noun} ID for "${input}".`);
  }
  if (matches.length > 1) {
    const list = matches.map((item) => `  ${item.id}  ${item.name}`).join('\n');
    throw new Error(`Multiple ${noun}s match "${input}". Use the numeric ${noun} ID:\n${list}`);
  }

  return String(matches[0].id);
}
