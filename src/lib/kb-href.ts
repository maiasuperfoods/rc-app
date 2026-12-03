/**
 * Knowledge Base URLs. Kept apart from kb.ts because that module reaches for the Supabase server
 * client, and client components (Da Vinci's answer citations, for one) need to link to a lesson
 * without dragging server-only code into the browser bundle.
 */
export const kbHref = {
  home: "/knowledge-base",
  category: (catId: string) => `/knowledge-base/${catId}`,
  chapter: (catId: string, chId: string) => `/knowledge-base/${catId}/${chId}`,
  lesson: (lessonId: string) => `/knowledge-base/lesson/${lessonId}`,
  edit: (lessonId: string) => `/knowledge-base/lesson/${lessonId}/edit`,
  admin: "/knowledge-base/admin",
};
