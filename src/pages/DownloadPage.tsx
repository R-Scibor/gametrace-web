import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/ui';
import { PageMeta } from '../components/PageMeta';
import { ApkQrCode } from '../components/welcome/ApkQrCode';
import { APK_DOWNLOAD_PATH, isApkDownloadReady } from '../lib/apkDownload';
import { releaseVersion } from '../lib/version';
import { useHealth } from '../hooks/useHealth';
import { useAuthStore } from '../store/authStore';
import styles from './DownloadPage.module.css';

export function DownloadPage() {
  const { t } = useTranslation(['download', 'welcome']);
  const { t: tSeo } = useTranslation('seo');
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { data: health } = useHealth();
  const version = releaseVersion(health?.version);
  const [apkAvailable, setApkAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;

    isApkDownloadReady()
      .then((ready) => {
        if (!cancelled) setApkAvailable(ready);
      })
      .catch(() => {
        if (!cancelled) setApkAvailable(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleDownload = async () => {
    if (await isApkDownloadReady()) {
      window.location.assign(APK_DOWNLOAD_PATH);
      return;
    }
    setApkAvailable(false);
  };

  const isSsr = typeof window === 'undefined';

  const primaryLabel =
    apkAvailable === null
      ? isSsr
        ? t('primary.download')
        : t('primary.checking')
      : apkAvailable
        ? t('primary.download')
        : t('primary.unavailable');

  const statusLabel =
    apkAvailable === null
      ? isSsr
        ? t('status.ready')
        : t('status.checking')
      : apkAvailable
        ? t('status.ready')
        : t('status.unavailable');

  const installSteps = [
    {
      n: '01',
      title: t('install.step1.title'),
      body: t('install.step1.body'),
    },
    {
      n: '02',
      title: t('install.step2.title'),
      body: t('install.step2.body'),
    },
    {
      n: '03',
      title: t('install.step3.title'),
      body: t('install.step3.body'),
    },
  ];

  return (
    <div className={styles.page}>
      <PageMeta
        title={tSeo('download.title')}
        description={tSeo('download.description')}
        canonicalPath="/download/"
        ogImageAlt={tSeo('ogImageAlt')}
      />
      <div className={styles.grain} aria-hidden />
      <div className={styles.glow} aria-hidden />

      <main className={styles.content}>
        <header className={styles.hero}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              {t('eyebrow')}
            </p>
            <h1 className={styles.title}>
              {t('titleLine1')}<span className={styles.titleAccent}>.</span>
              <br />
              {t('titleLine2')}<span className={styles.titleAccent}>.</span>
            </h1>
            <p className={styles.lead}>{t('lead')}</p>

            {apkAvailable === false && (
              <p className={styles.unavailable} role="status">
                {t('unavailable')}
              </p>
            )}

            <div className={styles.heroActions}>
              <Button
                className={apkAvailable === true ? styles.ctaGlow : undefined}
                disabled={apkAvailable !== true}
                onClick={handleDownload}
              >
                {primaryLabel}
              </Button>
              {isAuthenticated ? (
                <Link to="/" className={styles.secondaryLink}>
                  {t('goToDashboard')}
                </Link>
              ) : (
                <Link to="/welcome" className={styles.secondaryLink}>
                  {t('seeInBrowser')}
                </Link>
              )}
            </div>
          </div>

          <aside
            className={[styles.handoff, apkAvailable === true ? styles.handoffReady : ''].join(' ')}
            aria-label={t('handoff.ariaLabel')}
          >
            <div className={styles.handoffBar}>
              <span className={styles.handoffDot} />
              <span className={styles.handoffTitle}>{t('handoff.title')}</span>
              <span
                className={[
                  styles.handoffStatus,
                  apkAvailable === true ? styles.handoffStatusReady : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {statusLabel}
              </span>
            </div>
            <div className={styles.handoffBody}>
              <ApkQrCode size={176} visible />
              <p className={styles.handoffHint}>{t('handoff.hint')}</p>
            </div>
            <div className={styles.handoffFoot}>
              <span>gametrace / download</span>
              <span className={styles.handoffFootValue}>/download/</span>
            </div>
          </aside>
        </header>

        <section className={styles.installSection}>
          <details className={styles.installDetails}>
            <summary className={styles.installSummary}>{t('install.summary')}</summary>
            <ol className={styles.installSteps}>
              {installSteps.map((step) => (
                <li key={step.n} className={styles.installStep}>
                  <span className={styles.installNum}>{step.n}</span>
                  <div>
                    <h2 className={styles.installTitle}>{step.title}</h2>
                    <p className={styles.installBody}>{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </details>
        </section>
      </main>

      <footer className={styles.footer} role="contentinfo">
        <div className={styles.footerInner}>
          <div className={styles.footerLeft}>
            <span className={styles.footerDot} aria-hidden />
            <span>GAMETRACE</span>
          </div>
          <nav className={styles.footerLinks} aria-label={t('welcome:footer.info')}>
            <Link to="/faq" className={styles.footerLink}>
              {t('welcome:footer.faq')}
            </Link>
            <Link to="/privacy" className={styles.footerLink}>
              {t('welcome:footer.privacy')}
            </Link>
            {version && <span className={styles.footerMeta}>v{version}</span>}
          </nav>
        </div>
      </footer>
    </div>
  );
}
