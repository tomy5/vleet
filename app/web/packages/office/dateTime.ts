const pad = (n: number) => String(n).padStart(2, "0");

/** 日時を、この端末の時刻で ISO の書き方にする（例：2026-12-13 09:30） */
export function localDateTime(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
