'use client';

import { useEffect, useState } from 'react';
import { signalMarkdownReady } from 'geo-markdown/client';

export default function ClientPage() {
  const [description, setDescription] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/client-content', { signal: controller.signal })
      .then((response) => response.text())
      .then(setDescription)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) console.error(error);
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (description) void signalMarkdownReady().catch(console.error);
  }, [description]);

  return <main><h1>Exemplo client-side</h1><p>{description || 'Carregando conteúdo…'}</p></main>;
}
