import { registerRoot, Composition, staticFile } from 'remotion';
import { Film } from './Film';
import { timelineSchema } from './timeline';
registerRoot(() => (
  <Composition
    id="VerityFilm"
    component={Film}
    width={1920}
    height={1080}
    fps={30}
    durationInFrames={6000}
    defaultProps={{ scenes: [] }}
    calculateMetadata={async () => {
      const response = await fetch(staticFile('timeline.json'));
      const data = timelineSchema.parse(await response.json());
      return {
        durationInFrames: data.scenes.reduce((n, s) => n + Math.round(s.duration * 30), 0),
        props: { scenes: data.scenes },
      };
    }}
  />
));
