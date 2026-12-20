import { useEffect, useState } from 'react';
import * as z from 'zod';
import { Dialog } from '@/ui';
import { appVersion } from './aboutVersion';
import './about.css';

const credits = z.array(z.object({ id: z.string(), author: z.string(), license: z.string() }));
const manifest = z.object({ models: credits, textures: credits });

async function bundled(path: string, signal: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + path, { signal });
  if (!response.ok) throw new Error(path);
  return response;
}

export function About({ close }: { close: () => void }) {
  const [assets, setAssets] = useState<z.infer<typeof credits>>();
  const [license, setLicense] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void bundled('assets/manifest.json', signal)
      .then((res) => res.json() as Promise<unknown>)
      .then((data) => {
        const { models, textures } = manifest.parse(data);
        setAssets([...models, ...textures]);
      })
      .catch(() => {
        if (!signal.aborted) setAssets([]);
      });
    void bundled('fonts/OFL.txt', signal)
      .then((res) => res.text())
      .then(setLicense)
      .catch(() => {
        if (!signal.aborted) setLicense('');
      });
    return () => controller.abort();
  }, []);
  return (
    <Dialog title="Про програму" close={close}>
      <p className="pair">
        <strong>Меблярник {appVersion}</strong>
        <span>Збірка {__APP_VERSION__}</span>
      </p>
      <a
        href="https://github.com/HeeIlI/mebliarnyk/releases/latest"
        target="_blank"
        rel="noopener noreferrer"
      >
        Останній випуск на GitHub
      </a>
      <p>Логотип та іконки створила команда «Меблярника».</p>
      <p>Inter Variable © 2016 The Inter Project Authors · SIL Open Font License 1.1</p>
      <details>
        <summary>Ліцензія шрифту Inter</summary>
        {license === '' ? (
          <p role="alert">Не вдалося прочитати ліцензію шрифту.</p>
        ) : (
          <div className="about-credits" tabIndex={0} lang="en">
            {license ?? '…'}
          </div>
        )}
      </details>
      <p>
        Моделі й текстури Poly Haven ·{' '}
        <a
          href="https://creativecommons.org/publicdomain/zero/1.0/"
          target="_blank"
          rel="noopener noreferrer"
        >
          CC0 1.0
        </a>
      </p>
      <details>
        <summary>Автори моделей і текстур</summary>
        {assets?.length === 0 ? (
          <p role="alert">Не вдалося прочитати список авторів.</p>
        ) : (
          <ul className="about-credits" tabIndex={0}>
            {assets?.map(({ id, author, license }) => (
              <li key={id}>
                {id} · {author} · {license}
              </li>
            ))}
          </ul>
        )}
      </details>
    </Dialog>
  );
}
