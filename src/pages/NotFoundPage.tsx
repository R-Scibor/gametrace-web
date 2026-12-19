import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageMeta } from '../components/PageMeta';
import styles from './NotFoundPage.module.css';

export function NotFoundPage() {
  const { t } = useTranslation('common');

  return (
    <div className={styles.page}>
      <PageMeta
        title={`${t('notFound.title')} | GameTrace`}
        description={t('notFound.description')}
        noIndex
      />
      <div className={styles.content}>
        <h1 className={styles.title}>{t('notFound.title')}</h1>
        <p className={styles.lead}>{t('notFound.description')}</p>
        <div className={styles.actions}>
          <Link to="/app" className={styles.primaryLink}>
            {t('notFound.dashboardCta')}
          </Link>
        </div>
      </div>
    </div>
  );
}
