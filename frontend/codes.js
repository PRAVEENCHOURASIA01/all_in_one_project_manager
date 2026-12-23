const list = text => new Set(text.split(' '));
const C = 'if else for while do switch case break continue return new delete typeof instanceof in of void this super class extends static const let var function async await yield import export from default try catch finally throw true false null undefined enum struct union int float double char bool boolean byte short long unsigned signed string public private protected final abstract interface implements package goto sizeof include define namespace using template typename virtual override readonly internal type as is number any never declare';
const WORDS = {
  c: list(C),
  python: list('and as assert async await break class continue def del elif else except finally for from global if import in is lambda None nonlocal not or pass raise return True False try while with yield self print match case'),
  go: list('break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false string int int64 float64 bool byte rune error any'),
  rust: list('as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while i32 u32 i64 u64 f64 bool str String Vec Option Some None Ok Err'),
  sql: list('select from where insert into values update set delete create table drop alter add join left right inner outer full on as and or not null is in like between order by group having limit offset distinct union all primary key foreign references index view count sum avg min max case when then else end asc desc int integer varchar text date boolean default unique exists'),
  bash: list('if then else elif fi for in do done while until case esac function return exit echo export local source cd set unset read shift trap true false'),
  html: list(''), css: list('important media supports keyframes from to root'),
};
const SAME = { py: 'python', python3: 'python', golang: 'go', rs: 'rust', sh: 'bash', shell: 'bash', zsh: 'bash', mysql: 'sql', postgresql: 'sql', xml: 'html', svg: 'html', vue: 'html', scss: 'css', less: 'css', yml: 'yaml', rb: 'ruby' };
const HASH = ['python', 'bash', 'yaml', 'ruby', 'r', 'toml', 'perl', 'makefile', 'dockerfile', ''];

export const LANGUAGES = ['', 'python', 'javascript', 'java', 'c', 'cpp', 'html', 'css', 'sql', 'bash', 'go', 'rust'];

export function colour(text, lang = '') {
  const name = SAME[lang.toLowerCase()] ?? lang.toLowerCase(), known = WORDS[name] ?? (name === 'ruby' || name === '' ? new Set([...WORDS.python, ...WORDS.c]) : WORDS.c), any = name === 'sql';
  const comment = [name === 'html' ? '<!--[\\s\\S]*?(?:-->|$)' : '\\/\\*[\\s\\S]*?(?:\\*\\/|$)', !['python', 'bash', 'html', 'css', 'sql', 'yaml'].includes(name) && '\\/\\/.*', HASH.includes(name) && '#.*', name === 'sql' && '--.*'].filter(Boolean).join('|');
  const string = `${name === 'python' ? '"""[\\s\\S]*?(?:"""|$)|\'\'\'[\\s\\S]*?(?:\'\'\'|$)|' : ''}"(?:\\\\.|[^"\\\\\\n])*"?|'(?:\\\\.|[^'\\\\\\n])*'?|\`(?:\\\\.|[^\`\\\\])*\`?`;
  const shape = new RegExp(`(${comment})|(${string})|(\\b\\d[\\w.]*\\b)|(${name === 'html' ? '<\\/?[\\w-]+|\\/?>' : name === 'css' ? '[.#@:]?[\\w-]+(?=[^;{}]*\\{)|[\\w-]+(?=\\s*:)' : '(?!)'})|([\\p{L}_$][\\w$]*)`, 'gu');
  const out = [];
  let end = 0;
  for (const found of text.matchAll(shape)) {
    const [all, note, quote, number, mark, word] = found;
    const kind = note !== undefined ? 'note' : quote !== undefined ? 'quote' : number !== undefined ? 'number' : mark !== undefined ? 'word' : known.has(any ? word.toLowerCase() : word) ? 'word' : /^\s*\(/.test(text.slice(found.index + all.length)) ? 'call' : '';
    if (!kind) continue;
    if (found.index > end) out.push([text.slice(end, found.index), '']);
    out.push([all, kind]);
    end = found.index + all.length;
  }
  if (end < text.length) out.push([text.slice(end), '']);
  return out;
}
