import { useText } from '../i18n.ts';
import type { ModelState } from './model.ts';
import { DOWNLOAD_MEGABYTES, type ModelKind } from './models.ts';

/** Asks before it downloads anything, and says what for. */
export function ModelCard({ state, onGet }: { state: ModelState; onGet: (kind: ModelKind) => void }) {
  const t = useText();
  if (state.status === 'checking' || state.status === 'on') return null;
  if (state.status === 'loading')
    return state.first ? (
      <section className="model-card">
        <p role="status">{state.percent < 100 ? t('chatDownloading', { percent: state.percent }) : t('meaningStarting')}</p>
        <progress max={100} value={state.percent} />
        <p className="small">{t('chatDownloadingWhy')}</p>
      </section>
    ) : null;
  const megabytes = DOWNLOAD_MEGABYTES[state.kind];
  return (
    <section className="model-card">
      {state.status === 'failed' && <p>{t('chatModelFailed')}</p>}
      <p>{t(state.kind === 'writes' ? 'chatModelWhy' : 'chatFinderWhy')}</p>
      <button type="button" className="get" onClick={() => onGet(state.kind)}>
        {t('chatGet', { size: megabytes < 1000 ? `${megabytes} MB` : `${(megabytes / 1000).toFixed(1)} GB` })}
      </button>
    </section>
  );
}
