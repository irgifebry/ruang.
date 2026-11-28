/**
 * Source-level gate for the native back button.
 *
 * Node cannot import a `.jsx` module that pulls in `react-native` and
 * `expo-router`, so these checks parse source text. They exist because
 * `expo export` bundles an undefined named import without complaining — the
 * crash class that shipped blank screens in earlier tasks. Every screen that
 * mounts <BackButton> must import a binding the component really exports.
 *
 * Controller ruling: the history check is the optional-call form
 * `router.canGoBack?.() ?? false`, not the bare `router.canGoBack()` written in
 * the original brief.
 *
 * Run with: node --test tests/back-button.test.mjs (or: npm test).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const mobileRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(mobileRoot, relative), 'utf8');

const COMPONENT = 'src/components/BackButton.jsx';

/** Route file → exact fallback, and the relative path of the import. */
const ROUTES = [
  ['app/login.jsx', '/onboarding', '../src/components/BackButton.jsx'],
  ['app/register.jsx', '/login', '../src/components/BackButton.jsx'],
  ['app/reset-password.jsx', '/login', '../src/components/BackButton.jsx'],
  ['app/help.jsx', '/login', '../src/components/BackButton.jsx'],
  ['app/about.jsx', '/login', '../src/components/BackButton.jsx'],
  ['app/oauth-consent.jsx', '/login', '../src/components/BackButton.jsx'],
];

const TABS = [
  'app/(app)/index.jsx',
  'app/(app)/transactions.jsx',
  'app/(app)/history.jsx',
  'app/(app)/settings/index.jsx',
];

test('BackButton exports the default and both named bindings routes rely on', () => {
  const source = read(COMPONENT);
  assert.match(source, /export default function BackButton\(/);
  assert.match(source, /export\s*\{\s*BackButton\s*\}/);
  assert.match(source, /export function useAppBack\(fallback\)/);
  assert.match(source, /useRouter\(\)/);
});

test('useAppBack prefers history and otherwise replaces with the given fallback', () => {
  const source = read(COMPONENT);
  assert.match(source, /router\.canGoBack\?\.\(\)\s*\?\?\s*false/);
  assert.match(source, /canBack\s*\?\s*router\.back\(\)\s*:\s*router\.replace\(fallback\)/);
  assert.match(source, /return\s*\{\s*canBack,\s*goBack\s*\}/);
});

test('the control is a token-only, animated, accessible pressable', () => {
  const source = read(COMPONENT);
  assert.match(source, /<SolarIcon\s+name="arrow-left"/);
  assert.match(source, /<Pressable/);
  assert.match(source, /hitSlop=\{12\}/);
  assert.match(source, /Animated\.timing\(/);
  assert.match(source, /duration:\s*120/);
  assert.match(source, /useNativeDriver:\s*true/);
  assert.match(source, /accessibilityRole="button"/);
  assert.match(source, /accessibilityLabel=\{label\}/);
  assert.match(source, /marginBottom:\s*t\.spacing\.card/);
  assert.match(source, /tokens\(/);
  assert.doesNotMatch(source, /#[0-9a-fA-F]{3,8}\b/, 'no hex literal in the component');
});

test('the back row is a real tap target, not a cramped inline label', () => {
  const source = read(COMPONENT);
  const wrap = source.slice(source.indexOf('    wrap: {'), source.indexOf('    // The gap sits'));
  assert.match(wrap, /backgroundColor:\s*t\.bg/, 'the wrapper must not show the white web background');
  assert.match(wrap, /alignSelf:\s*'stretch'/);
  assert.match(
    source,
    /rowWrap:\s*\{[^}]*marginBottom:\s*t\.spacing\.card/,
    'the card gap must stay inside the painted wrapper',
  );
  const row = source.slice(source.indexOf('    row: {'), source.indexOf('    label: {'));
  assert.match(row, /alignSelf:\s*'flex-start'/);
  assert.match(row, /minHeight:\s*44/);
  assert.match(row, /paddingVertical:\s*8/);
  assert.match(row, /paddingHorizontal:\s*12/);
  assert.match(source, /<SolarIcon name="arrow-left" size=\{20\}/);
  const label = source.slice(source.indexOf('    label: {'), source.indexOf('  });', source.indexOf('    label: {')));
  assert.match(label, /fontSize:\s*14/);
});

test('six router-backed screens mount BackButton with the exact fallback', () => {
  const component = read(COMPONENT);
  // Pin the imports themselves: expo export does not catch an undefined binding.
  assert.match(component, /export default function BackButton\(/);
  assert.match(component, /export\s*\{\s*BackButton\s*\}/);

  for (const [route, fallback, importPath] of ROUTES) {
    const source = read(route);
    assert.match(
      source,
      new RegExp(`<BackButton\\s+fallback="${fallback.replace(/\//g, '\\/')}"`),
      `${route} must mount <BackButton fallback="${fallback}" />`,
    );
    assert.match(
      source,
      new RegExp(`import\\s+BackButton\\s+from\\s+['"]${importPath.replace(/\./g, '\\.')}['"]`),
      `${route} must import the default BackButton from ${importPath}`,
    );
  }
});

test('Profil owns its back control in the header, not as a sibling in the route', () => {
  const route = read('app/settings/profile.jsx');
  const profile = read('src/screens/Profile.jsx');
  assert.doesNotMatch(route, /BackButton/, 'no standalone sibling above the screen');
  assert.match(
    profile,
    /import\s*\{[^}]*\buseAppBack\b[^}]*\}\s*from\s*['"][^'"]*components\/BackButton\.jsx['"]/,
  );
  assert.match(profile, /useAppBack\('\/settings'\)/, 'the fallback must still be /settings');
  const header = profile.slice(profile.indexOf('<View style={s.header}>'), profile.indexOf('{isDemo ?'));
  assert.match(header, /<Pressable\s+style=\{s\.backRow\}/);
  assert.match(header, /onPress=\{goBack\}/);
  assert.match(header, /accessibilityLabel="Kembali"/);
  assert.ok(header.indexOf('s.backRow') < header.indexOf('s.headerTitle'), 'back precedes the title');
  const headerStyle = profile.slice(profile.indexOf('    header: {'), profile.indexOf('    bannerSlot:'));
  assert.match(headerStyle, /flexDirection:\s*'row'/, 'back and title share one fixed row');
  assert.match(headerStyle, /marginBottom:\s*t\.spacing\.card/);
  const row = profile.slice(profile.indexOf('    backRow: {'), profile.indexOf('    backLabel: {'));
  assert.match(row, /minHeight:\s*44/);
  assert.doesNotMatch(row, /marginBottom:/, 'the row gap belongs to the header, not the control');
});

test('the four tabs do not carry a back button', () => {
  for (const tab of TABS) {
    assert.doesNotMatch(read(tab), /BackButton/, `${tab} already has the tab bar`);
  }
});

test('onboarding returns to the previous slide locally, not through router history', () => {
  const source = read('src/screens/Onboarding.jsx');
  assert.match(source, /function BackButton\(/, 'onboarding needs its own slide-level control');
  assert.doesNotMatch(source, /components\/BackButton/, 'the router-based button must not be imported here');
  assert.match(source, /<BackButton\b/);
  assert.match(source, /goTo\(position - 1\)/, 'slide back calls goTo(position - 1)');
  assert.match(source, /<SolarIcon name="arrow-left" size=\{20\}/);
  assert.match(source, /height:\s*44/);
  assert.doesNotMatch(source, /router\.back\(/, 'slide back must never call router.back()');
  assert.doesNotMatch(source, /<Text style=\{s\.backText\}>Kembali<\/Text>/, 'the old standalone text is gone');
});

test('Lanjut stays on the right of the onboarding controls on every slide', () => {
  const source = read('src/screens/Onboarding.jsx');
  // PressableScale's Animated.View is the flex child, so an auto margin on the
  // inner Pressable does nothing. A flex spacer on the left is what pushes
  // Lanjut right when slide 1 has no back button.
  assert.match(source, /navSpacer:\s*\{\s*flex:\s*1\s*\}/);
  assert.match(source, /<View style=\{s\.navSpacer\} \/>/);
  assert.match(source, /nav:\s*\{[^}]*flexDirection:\s*'row'/);
  assert.doesNotMatch(source, /marginLeft:\s*['"]auto['"]/);
});

test('the final-slide CTA labels are centered inside their buttons', () => {
  const source = read('src/screens/Onboarding.jsx');
  const block = (name, next) => {
    const start = source.indexOf(`    ${name}:`);
    assert.ok(start >= 0, `the ${name} style must exist`);
    return source.slice(start, source.indexOf(`    ${next}:`, start));
  };

  // Masuk's arrow is taken out of the flow, otherwise only the text+icon
  // group is centered and the word itself sits left of the button centre.
  const label = block('primaryLabel', 'primaryIcon');
  assert.match(label, /flex:\s*1/);
  assert.match(label, /alignItems:\s*'center'/);
  assert.match(label, /justifyContent:\s*'center'/);
  assert.match(block('primaryIcon', 'primaryText'), /position:\s*'absolute'/);
  assert.match(source, /<View style=\{s\.primaryLabel\}>/);
  assert.match(source, /<View style=\{s\.primaryIcon\}/);

  for (const name of ['primaryText', 'secondaryText', 'linkText']) {
    assert.match(block(name, name === 'linkText' ? 'footer' : name === 'primaryText' ? 'secondary' : 'link'), /textAlign:\s*'center'/, `${name} must center its label`);
  }
  const link = block('link', 'linkText');
  assert.match(link, /alignItems:\s*'center'/);
  assert.match(link, /justifyContent:\s*'center'/);
});

test('all four tab icons have a legible explicit size and keep token colors', () => {
  const layout = read('app/(app)/_layout.jsx');
  const icons = [...layout.matchAll(/<SolarIcon\s+name="([^"]+)"\s+size=\{([^}]+)\}\s+color=\{color\}\s*\/>/g)];
  assert.equal(icons.length, 4, 'each of the four tabs needs one icon');
  assert.deepEqual(icons.map((match) => match[1]), ['wallet', 'tag', 'history-3', 'settings']);
  for (const match of icons) {
    assert.equal(match[2], 'Math.max(size, 28)', `${match[1]} must not use the tiny default`);
  }
  assert.match(layout, /tabBarActiveTintColor:\s*t\.accentText/);
  assert.match(layout, /tabBarInactiveTintColor:\s*t\.muted/);
});

test('the Settings Lainnya rows use clear icon names that exist in solar-paths', () => {
  const settings = read('src/screens/Settings.jsx');
  const links = settings.slice(
    settings.indexOf('const ACCOUNT_LINKS = ['),
    settings.indexOf('];', settings.indexOf('const ACCOUNT_LINKS = [')),
  );
  const paths = read('src/theme/solar-paths.js');
  const expected = [
    ['Profil', 'user-circle', '/settings/profile'],
    ['Bantuan', 'question-circle', '/help'],
    ['Tentang', 'info-circle', '/about'],
  ];
  for (const [label, icon, path] of expected) {
    assert.match(
      links,
      new RegExp(`label:\\s*'${label}',\\s*icon:\\s*'${icon}',\\s*path:\\s*'${path.replace(/\//g, '\\/')}'`),
      `the ${label} row must use ${icon}`,
    );
    assert.match(paths, new RegExp(`"${icon}":\\s*"M`), `${icon} must exist in solar-paths.js`);
  }
  assert.doesNotMatch(links, /icon:\s*'help'/, 'the old help glyph is a half circle, not a question');
});

test('the auth switch link colours only its action span, inside the same Pressable', () => {
  const source = read('src/screens/AuthScreen.jsx');
  const pressable = source.slice(source.indexOf('style={s.switchMode}'), source.indexOf('</Pressable>', source.indexOf('style={s.switchMode}')));
  assert.match(pressable, /router\.replace\(isLogin \? '\/register' : '\/login'\)/);
  assert.match(pressable, /<Text style=\{s\.switchText\}>/);
  assert.match(pressable, /Belum punya akun\? /);
  assert.match(pressable, /Sudah punya akun\? /);
  assert.match(pressable, /<Text style=\{s\.switchAccent\}>/);
  assert.match(pressable, /'Daftar di sini'/);
  assert.match(pressable, /'Masuk di sini'/);
  assert.match(source, /switchAccent:\s*\{[^}]*color:\s*t\.accentText/);
  assert.doesNotMatch(source, /switchText:\s*\{[^}]*Daftar di sini/);
});
