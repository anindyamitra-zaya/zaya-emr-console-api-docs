export type CodeLanguage = 'json' | 'python' | 'curl';

export type CodeTokenType =
  | 'plain'
  | 'key'
  | 'keyLevel2'
  | 'keyLevel3'
  | 'string'
  | 'number'
  | 'boolean'
  | 'keyword'
  | 'function'
  | 'flag'
  | 'variable'
  | 'comment'
  | 'bracket'
  | 'punctuation';

export interface CodeToken {
  text: string;
  type: CodeTokenType;
}

const PYTHON_KEYWORDS = new Set([
  'import',
  'from',
  'as',
  'if',
  'else',
  'elif',
  'for',
  'in',
  'return',
  'def',
  'class',
  'with',
  'try',
  'except',
  'and',
  'or',
  'not',
  'is',
  'None',
  'True',
  'False',
]);

const HTTP_VERBS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

function getJsonKeyTokenType(objectDepth: number): CodeTokenType {
  if (objectDepth <= 1) return 'key';
  const mod = (objectDepth - 1) % 3;
  if (mod === 1) return 'keyLevel2';
  if (mod === 2) return 'keyLevel3';
  return 'key';
}

function tokenizeJsonLine(
  line: string,
  initialObjectDepth: number
): { tokens: CodeToken[]; objectDepth: number } {
  const tokens: CodeToken[] = [];
  let objectDepth = initialObjectDepth;
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    // Whitespace
    if (/\s/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /\s/.test(line[j])) j += 1;
      tokens.push({ text: line.slice(i, j), type: 'plain' });
      i = j;
      continue;
    }

    // String (distinguish object key by hierarchy depth vs string value)
    if (ch === '"') {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
        } else if (line[j] === '"') {
          j += 1;
          break;
        } else {
          j += 1;
        }
      }
      let k = j;
      while (k < line.length && line[k] === ' ') k += 1;
      const isKey = line[k] === ':';
      const tokenType: CodeTokenType = isKey ? getJsonKeyTokenType(objectDepth) : 'string';
      tokens.push({ text: line.slice(i, j), type: tokenType });
      i = j;
      continue;
    }

    // Number
    if (ch === '-' || /[0-9]/.test(ch)) {
      const rest = line.slice(i);
      const match = rest.match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (match) {
        tokens.push({ text: match[0], type: 'number' });
        i += match[0].length;
        continue;
      }
    }

    // Boolean / null
    const rest = line.slice(i);
    const boolMatch = rest.match(/^(?:true|false|null)\b/);
    if (boolMatch) {
      tokens.push({ text: boolMatch[0], type: 'boolean' });
      i += boolMatch[0].length;
      continue;
    }

    // Brackets & Braces (track object hierarchy depth on { / })
    if ('{}[]'.includes(ch)) {
      if (ch === '{') {
        objectDepth += 1;
      } else if (ch === '}') {
        objectDepth = Math.max(0, objectDepth - 1);
      }
      tokens.push({ text: ch, type: 'bracket' });
      i += 1;
      continue;
    }

    // Punctuation
    if (':,'.includes(ch)) {
      tokens.push({ text: ch, type: 'punctuation' });
      i += 1;
      continue;
    }

    tokens.push({ text: ch, type: 'plain' });
    i += 1;
  }

  return { tokens, objectDepth };
}

function tokenizePythonLine(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    // Whitespace
    if (/\s/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /\s/.test(line[j])) j += 1;
      tokens.push({ text: line.slice(i, j), type: 'plain' });
      i = j;
      continue;
    }

    // Comment
    if (ch === '#') {
      tokens.push({ text: line.slice(i), type: 'comment' });
      break;
    }

    // Quoted strings
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
        } else if (line[j] === quote) {
          j += 1;
          break;
        } else {
          j += 1;
        }
      }
      // Check if followed by ':' (dict key in python literal)
      let k = j;
      while (k < line.length && line[k] === ' ') k += 1;
      const isKey = line[k] === ':';
      tokens.push({ text: line.slice(i, j), type: isKey ? 'key' : 'string' });
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch)) {
      const match = line.slice(i).match(/^\d+(?:\.\d+)?/);
      if (match) {
        tokens.push({ text: match[0], type: 'number' });
        i += match[0].length;
        continue;
      }
    }

    // Identifiers & keywords
    if (/[a-zA-Z_]/.test(ch)) {
      const match = line.slice(i).match(/^[a-zA-Z_][a-zA-Z0-9_]*/);
      if (match) {
        const word = match[0];
        const nextChar = line[i + word.length];
        if (PYTHON_KEYWORDS.has(word)) {
          const type: CodeTokenType =
            word === 'None' || word === 'True' || word === 'False' ? 'boolean' : 'keyword';
          tokens.push({ text: word, type });
        } else if (nextChar === '(') {
          tokens.push({ text: word, type: 'function' });
        } else if (nextChar === '=' && i > 0 && line[i - 1] !== ' ') {
          tokens.push({ text: word, type: 'variable' });
        } else {
          tokens.push({ text: word, type: 'plain' });
        }
        i += word.length;
        continue;
      }
    }

    // Punctuation
    if ('{}[]():,.='.includes(ch)) {
      tokens.push({ text: ch, type: 'punctuation' });
      i += 1;
      continue;
    }

    tokens.push({ text: ch, type: 'plain' });
    i += 1;
  }

  return tokens;
}

function tokenizeCurlStringWithVars(raw: string): CodeToken[] {
  const parts: CodeToken[] = [];
  const regex = /(\$[A-Z0-9_]+)/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(raw)) !== null) {
    if (m.index > lastIndex) {
      parts.push({ text: raw.slice(lastIndex, m.index), type: 'string' });
    }
    parts.push({ text: m[0], type: 'variable' });
    lastIndex = m.index + m[0].length;
  }
  if (lastIndex < raw.length) {
    parts.push({ text: raw.slice(lastIndex), type: 'string' });
  }
  return parts.length > 0 ? parts : [{ text: raw, type: 'string' }];
}

function tokenizeCurlLine(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    // Whitespace
    if (/\s/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /\s/.test(line[j])) j += 1;
      tokens.push({ text: line.slice(i, j), type: 'plain' });
      i = j;
      continue;
    }

    // Quoted strings
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
        } else if (line[j] === quote) {
          j += 1;
          break;
        } else {
          j += 1;
        }
      }
      const raw = line.slice(i, j);
      if (quote === '"') {
        tokens.push(...tokenizeCurlStringWithVars(raw));
      } else {
        tokens.push({ text: raw, type: 'string' });
      }
      i = j;
      continue;
    }

    // Flags (-X, -H, -d, --header)
    if (ch === '-') {
      const match = line.slice(i).match(/^--?[a-zA-Z0-9-]+/);
      if (match) {
        tokens.push({ text: match[0], type: 'flag' });
        i += match[0].length;
        continue;
      }
    }

    // Trailing backslash line continuation
    if (ch === '\\') {
      tokens.push({ text: '\\', type: 'punctuation' });
      i += 1;
      continue;
    }

    // Env variable
    if (ch === '$') {
      const match = line.slice(i).match(/^\$[A-Z0-9_]+/);
      if (match) {
        tokens.push({ text: match[0], type: 'variable' });
        i += match[0].length;
        continue;
      }
    }

    // Words (curl, HTTP verb, etc.)
    const wordMatch = line.slice(i).match(/^[a-zA-Z_][a-zA-Z0-9_-]*/);
    if (wordMatch) {
      const word = wordMatch[0];
      if (word === 'curl') {
        tokens.push({ text: word, type: 'keyword' });
      } else if (HTTP_VERBS.has(word)) {
        tokens.push({ text: word, type: 'function' });
      } else {
        tokens.push({ text: word, type: 'plain' });
      }
      i += word.length;
      continue;
    }

    tokens.push({ text: ch, type: 'plain' });
    i += 1;
  }

  return tokens;
}

export function tokenizeCode(code: string, language: CodeLanguage): CodeToken[][] {
  const lines = code.split('\n');
  if (language === 'json') {
    let objectDepth = 0;
    return lines.map((line) => {
      const res = tokenizeJsonLine(line, objectDepth);
      objectDepth = res.objectDepth;
      return res.tokens;
    });
  }
  return lines.map((line) => {
    if (language === 'python') return tokenizePythonLine(line);
    return tokenizeCurlLine(line);
  });
}
