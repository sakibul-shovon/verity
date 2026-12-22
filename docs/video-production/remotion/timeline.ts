import { z } from 'zod';
export const sceneSchema = z.object({
  id: z.string(),
  duration: z.number().positive(),
  chapter: z.string(),
  title: z.string(),
  cues: z.array(
    z.object({ text: z.string(), start: z.number().nonnegative(), end: z.number().positive() }),
  ),
});
export const timelineSchema = z.object({ scenes: z.array(sceneSchema).min(1) });
export type Scene = z.infer<typeof sceneSchema>;
