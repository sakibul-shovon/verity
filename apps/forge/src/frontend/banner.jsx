import React, { useEffect, useState } from 'react';
import ForgeReconciler, { SectionMessage, Text } from '@forge/react';
import { call } from './shared';

const App = () => {
  const [data, setData] = useState(null);
  useEffect(() => {
    call('pageBanner', {}).then(setData);
  }, []);

  if (data === null || data.error || !data.show) return null;
  return (
    <SectionMessage appearance="warning" title="Some statements may be outdated">
      <Text>
        {`${data.count} ${data.count === 1 ? 'statement' : 'statements'} on this page may be outdated or in conflict. Open the Verity item below the title for the evidence.`}
      </Text>
    </SectionMessage>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
