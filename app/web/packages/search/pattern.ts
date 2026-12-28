/** 探す文字の長さの上限（長い正規表現ほど重くなりやすいため） */
export const MAX_QUERY_LENGTH = 1000;

/** 正規表現の記号をそのままの文字にする（u フラグでは「-」「/」は前に \ を付けられないので付けない） */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 計算が爆発するおそれのある正規表現かを調べる。
 * 見つけるのは「繰り返しの中にまた繰り返しがある」形（(a+)+、(.*)*、(\d+)*$ など）。
 * {1,3} のように上限のある繰り返しは数えない
 */
export function hasNestedRepeat(source: string): boolean {
  /** 開いている括弧ごとに、中に上限のない繰り返しがあるか */
  const groups: { unbounded: boolean }[] = [];
  /** 直前の「くくり」（1文字か、閉じた括弧）の中に上限のない繰り返しがあるか */
  let lastAtomUnbounded = false;
  let lastWasGroup = false;
  const markUnbounded = () => {
    for (const g of groups) g.unbounded = true;
  };
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (ch === "\\") {
      i++;
      lastAtomUnbounded = false;
      lastWasGroup = false;
      continue;
    }
    if (ch === "[") {
      // 文字の組（[...]）は1文字として読み飛ばす
      i++;
      if (source[i] === "^") i++;
      if (source[i] === "]") i++;
      while (i < source.length && source[i] !== "]") {
        if (source[i] === "\\") i++;
        i++;
      }
      lastAtomUnbounded = false;
      lastWasGroup = false;
      continue;
    }
    if (ch === "(") {
      groups.push({ unbounded: false });
      // (?: (?= (?! (?<= (?<! (?<name> の印は読み飛ばす
      if (source[i + 1] === "?") {
        i++;
        if (source[i + 1] === "<" && source[i + 2] !== "=" && source[i + 2] !== "!") {
          const close = source.indexOf(">", i);
          if (close > 0) i = close;
        } else {
          i++;
          if (source[i] === "<") i++;
        }
      }
      lastWasGroup = false;
      continue;
    }
    if (ch === ")") {
      const g = groups.pop();
      lastAtomUnbounded = g?.unbounded ?? false;
      lastWasGroup = true;
      continue;
    }
    let unbounded: boolean | null = null;
    let length = 1;
    if (ch === "*" || ch === "+") unbounded = true;
    else if (ch === "?") unbounded = false;
    else if (ch === "{") {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(source.slice(i));
      if (m) {
        unbounded = m[2] !== undefined && m[3] === "";
        length = m[0].length;
      }
    }
    if (unbounded === null) {
      lastAtomUnbounded = false;
      lastWasGroup = false;
      continue;
    }
    if (unbounded && lastWasGroup && lastAtomUnbounded) {
      return true;
    }
    if (unbounded) markUnbounded();
    i += length - 1;
    // 繰り返しのあとの ? や +（a*? など）はそのまま読む
    if (source[i + 1] === "?" || source[i + 1] === "+") i++;
    lastAtomUnbounded = unbounded || (lastWasGroup && lastAtomUnbounded);
    lastWasGroup = false;
  }
  return false;
}

/**
 * 置き換える文字の中の $1・$<名前>・$&・$$ と、\n・\t・\\ を、当たった所から作る（正規表現のときだけ）。
 * 当たった所の文字は元の文字（全角を半角にする前）から取る
 */
export function expandReplacement(replacement: string, original: string, match: RegExpExecArray): string {
  const indices = match.indices!;
  const group = (n: number) => {
    const span = indices[n];
    return span ? original.slice(span[0], span[1]) : "";
  };
  let out = "";
  for (let i = 0; i < replacement.length; i++) {
    const ch = replacement[i]!;
    const next = replacement[i + 1];
    if (ch === "\\" && next !== undefined && "nt\\".includes(next)) {
      out += next === "n" ? "\n" : next === "t" ? "\t" : "\\";
      i++;
      continue;
    }
    if (ch !== "$" || next === undefined) {
      out += ch;
      continue;
    }
    if (next === "$") {
      out += "$";
      i++;
    } else if (next === "&") {
      out += group(0);
      i++;
    } else if (next === "<") {
      const close = replacement.indexOf(">", i);
      const name = close > 0 ? replacement.slice(i + 2, close) : "";
      const span = name && indices.groups?.[name];
      if (close > 0 && indices.groups && name in indices.groups) {
        out += span ? original.slice(span[0], span[1]) : "";
        i = close;
      } else out += ch;
    } else if (next >= "0" && next <= "9") {
      // 2桁の番号は、その番号の括弧があるときだけ2桁として読む
      const two = replacement.slice(i + 1, i + 3);
      const count = match.length - 1;
      if (/^\d\d$/.test(two) && Number(two) >= 1 && Number(two) <= count) {
        out += group(Number(two));
        i += 2;
      } else if (Number(next) >= 1 && Number(next) <= count) {
        out += group(Number(next));
        i++;
      } else out += ch;
    } else out += ch;
  }
  return out;
}

export type MatchMode = "contains" | "prefix" | "suffix" | "exact";

export function searchPattern(query: string, regex: boolean, sensitive: boolean, matchMode: MatchMode = "contains") {
  let source = regex ? query : escapeRegExp(query);
  const flags = sensitive ? "mu" : "imu";
  // u でもペアの途中で否定先読み・後読みや単語境界が成立する処理系がある。
  // ^/$ で行の端に限定し、さらに改行の前後を除く。利用者の式は複数行モードのまま。
  let start = matchMode === "prefix" || matchMode === "exact" ? "^(?<![\\s\\S])" : "";
  const end = matchMode === "suffix" || matchMode === "exact" ? "$(?![\\s\\S])" : "";
  if (matchMode === "contains" && regex && (source.includes("(?") || /\\[bB]/.test(source))) {
    // 部分一致の位置指定は、次の1文字を読める位置か行末から始める。
    start = "(?=[\\s\\S]|$)";
  }
  if (start || end) {
    if (regex) new RegExp(source, flags);
    source = start + "(?:" + source + ")" + end;
  }
  return new RegExp(source, (regex ? "dg" : "g") + flags);
}
