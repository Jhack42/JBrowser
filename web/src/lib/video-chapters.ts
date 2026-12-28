export interface VideoChapter {
  startTime: number;
  title: string;
}

export function parseVideoTimestamp(timestamp: string): number | null {
  const parts = timestamp.split(":").map(Number);
  if (parts.some((part) => !Number.isInteger(part) || part < 0)) return null;

  if (parts.length === 2) {
    const [minutes, seconds] = parts;
    if (seconds >= 60) return null;
    return minutes * 60 + seconds;
  }

  if (parts.length === 3) {
    const [hours, minutes, seconds] = parts;
    if (minutes >= 60 || seconds >= 60) return null;
    return hours * 3600 + minutes * 60 + seconds;
  }

  return null;
}

function cleanChapterTitle(title: string): string {
  return title
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "")
    .replace(/^[\s\p{S}\p{C}]+/u, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseVideoChapters(description: string | null | undefined, duration: number): VideoChapter[] {
  if (!description || !Number.isFinite(duration) || duration <= 0) return [];

  const chapters: VideoChapter[] = [];

  for (const line of description.split(/\r?\n/)) {
    const match = line.match(/^[\s\p{P}\p{S}\p{C}]*(\d+:\d{2}(?::\d{2})?)\]?\s*(.*)$/u);
    if (!match) continue;

    const startTime = parseVideoTimestamp(match[1]);
    const title = cleanChapterTitle(match[2]);
    if (startTime === null || !title) continue;
    chapters.push({ startTime, title });
  }

  if (chapters.length < 2 || chapters[0].startTime > 1) return [];

  for (let index = 0; index < chapters.length; index += 1) {
    const chapter = chapters[index];
    const nextChapter = chapters[index + 1];
    if (chapter.startTime >= duration) return [];
    if (nextChapter && nextChapter.startTime <= chapter.startTime) return [];

    const chapterDuration = (nextChapter?.startTime ?? duration) - chapter.startTime;
    if (chapterDuration < 10) return [];
  }

  return chapters;
}

export function getVideoChapterAtTime(chapters: VideoChapter[], currentTime: number): VideoChapter | null {
  for (let index = chapters.length - 1; index >= 0; index -= 1) {
    if (currentTime >= chapters[index].startTime) return chapters[index];
  }

  return null;
}
