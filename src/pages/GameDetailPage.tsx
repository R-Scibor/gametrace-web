import { useMemo, useState } from 'react';
import { useLocation, useParams, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { useGame, useUpdateGamePreference } from '../hooks/useGames';
import { useGameSessions } from '../hooks/useGameSessions';
import { useGameStats } from '../hooks/useGameStats';
import { formatDuration, formatRecency, EMPTY_VALUE } from '../lib/format';
import { useFormat } from '../hooks/useFormat';
import { Cover } from '../components/Cover';
import { GameActionsMenu } from '../components/games/GameActionsMenu';
import { CoverDialog } from '../components/games/CoverDialog';
import { ReportDuplicateDialog } from '../components/games/ReportDuplicateDialog';
import { BackLink, ErrorBanner, SectionHeader, Skeleton, Button } from '../components/ui';
import { SessionList } from '../components/games/SessionList';
import type { Game } from '../types/api';
import styles from './GameDetailPage.module.css';

function GameDetailSkeleton() {
  return (
    <div className={styles.container}>
      <div className={styles.hero}>
        <div className={styles.heroContent}>
          <Skeleton height={224} width={168} />
          <div className={styles.info} style={{ flex: 1 }}>
            <Skeleton height={14} width={140} />
            <Skeleton height={40} width="55%" style={{ marginTop: 10 }} />
            <div className={styles.metrics} style={{ marginTop: 18 }}>
              <Skeleton height={44} width={70} />
              <Skeleton height={44} width={70} />
              <Skeleton height={44} width={70} />
            </div>
          </div>
        </div>
      </div>
      <Skeleton height={20} width={200} />
      <Skeleton height={120} />
    </div>
  );
}

export function GameDetailPage() {
  const { t } = useTranslation('gameDetail');
  const { formatDateFull } = useFormat();
  const { gameId } = useParams();
  const id = Number(gameId);
  const location = useLocation();
  const gameFromNav = (location.state as { game?: Game } | null)?.game;

  const {
    data: game,
    isLoading: gameLoading,
    isError: isGameError,
    error: gameError,
    refetch: refetchGame,
  } = useGame(id, gameFromNav);
  const {
    data: stats,
    isLoading: statsLoading,
    isError: isStatsError,
    refetch: refetchStats,
  } = useGameStats(id);
  const {
    data: sessionPages,
    isLoading: sessionsLoading,
    isError: isSessionsError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch: refetchSessions,
  } = useGameSessions(id);
  const prefMut = useUpdateGamePreference(id);
  const [coverDialogOpen, setCoverDialogOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const sessions = useMemo(() => sessionPages?.pages.flat() ?? [], [sessionPages]);

  const is404 =
    (axios.isAxiosError(gameError) && gameError.response?.status === 404) ||
    (!gameLoading && !isGameError && game === null);

  if (is404) return <Navigate to="/library" replace />;

  if (isGameError) {
    return (
      <>
        <BackLink to="/library">{t('back')}</BackLink>
        <div className={styles.container}>
          <ErrorBanner onRetry={() => refetchGame()} />
        </div>
      </>
    );
  }

  if (gameLoading || statsLoading || sessionsLoading) return <GameDetailSkeleton />;
  if (!game) return <Navigate to="/library" replace />;

  const sessionCount = stats?.session_count ?? 0;
  const totalSeconds = stats?.total_seconds ?? 0;
  const avgSeconds = sessionCount ? Math.round(totalSeconds / sessionCount) : 0;
  const canAccept = game.enrichment_status === 'NEEDS_REVIEW' && game.is_accepted !== true;
  const lastPlayed = stats?.last_played ?? game.last_played ?? null;

  const metrics = [
    { label: t('metrics.sessions'), value: String(sessionCount) },
    { label: t('metrics.total'), value: formatDuration(totalSeconds) },
    { label: t('metrics.avg'), value: sessionCount ? formatDuration(avgSeconds) : EMPTY_VALUE },
    {
      label: t('metrics.firstPlayed'),
      value: stats?.first_played ? formatDateFull(stats.first_played) : EMPTY_VALUE,
    },
    // Last played is not repeated here: the hero eyebrow already shows it.
  ];

  return (
    <>
      <BackLink to="/library">{t('back')}</BackLink>
      <div className={styles.container}>

        <section className={styles.hero}>
          <div className={styles.backdropWrapper} aria-hidden>
            {game.cover_image_url && (
              <div
                className={styles.backdrop}
                style={{ backgroundImage: `url(${game.cover_image_url})` }}
              />
            )}
            <div className={styles.heroScrim} />
          </div>

          <GameActionsMenu
            game={game}
            canAccept={canAccept}
            onOpenCoverDialog={() => setCoverDialogOpen(true)}
            onOpenReportDuplicate={() => setReportOpen(true)}
            prefMut={prefMut}
          />

          <div className={styles.heroContent}>
            <div className={styles.coverWrapper}>
              <Cover
                gameId={id}
                coverImageUrl={game.cover_image_url}
                placeholderChar={game.primary_name}
                className={styles.cover}
              />
            </div>
            <div className={styles.info}>
              <span className={styles.eyebrow}>
                {lastPlayed
                  ? t('eyebrow.lastPlayed', { recency: formatRecency(lastPlayed) })
                  : t('eyebrow.inLibrary')}
              </span>
              <h1 className={styles.title}>{game.primary_name}</h1>
              {(canAccept || game.is_ignored) && (
                <div className={styles.badges}>
                  {canAccept && <span className={styles.reviewBadge}>{t('badges.needsReview')}</span>}
                  {game.is_ignored && <span className={styles.ignoredBadge}>{t('badges.ignored')}</span>}
                </div>
              )}
              {isStatsError ? (
                <ErrorBanner onRetry={() => refetchStats()} />
              ) : (
                <div className={styles.metrics}>
                  {metrics.map((m) => (
                    <div key={m.label} className={styles.metric}>
                      <span
                        className={[
                          styles.metricValue,
                          m.value === EMPTY_VALUE && styles.metricValueEmpty,
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        {m.value}
                      </span>
                      <span className={styles.metricLabel}>{m.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        <div>
          <SectionHeader title={t('history.title')} />
          {isSessionsError ? (
            <ErrorBanner onRetry={() => refetchSessions()} />
          ) : (
            <>
              <SessionList sessions={sessions} />
              {hasNextPage && (
                <div className={styles.loadMore}>
                  <Button
                    variant="secondary"
                    loading={isFetchingNextPage}
                    onClick={() => fetchNextPage()}
                  >
                    {t('history.loadMore')}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        <CoverDialog
          game={game}
          open={coverDialogOpen}
          onClose={() => setCoverDialogOpen(false)}
        />
        <ReportDuplicateDialog
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          source={{ id: game.id, name: game.primary_name }}
        />
      </div>
    </>
  );
}
