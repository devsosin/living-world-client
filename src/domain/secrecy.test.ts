// D-035: the client bundle must not carry names or conditions of skills nobody has discovered yet.
const sources = import.meta.glob(
  [
    '/src/{ui,domain,application,state,app}/**/*.{ts,tsx}',
    '/src/infrastructure/{http,realtime}/**/*.ts',
    '!/src/**/*.test.{ts,tsx}',
  ],
  { eager: true, query: '?raw', import: 'default' },
) as Record<string, string>;

// Ids and names of the design/21 skill list that the client has no reason to know.
const HIDDEN = [
  'power_strike',
  'aimed_shot',
  'iron_skin',
  'field_medicine',
  'trade_sense',
  'haggling',
  'leadership',
  'tracking',
  'scouting',
  '강타',
  '조준 사격',
  '강건',
  '응급처치',
  '거래감',
  '흥정',
  '통솔',
];

describe('undiscovered skills stay out of the client', () => {
  it('scans real source files', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(50);
  });

  it.each(HIDDEN)('"%s" appears in no app source', (word) => {
    const hits = Object.entries(sources)
      .filter(([, text]) => text.includes(word))
      .map(([path]) => path);
    expect(hits).toEqual([]);
  });
});
