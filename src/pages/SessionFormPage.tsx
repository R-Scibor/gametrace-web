import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import type { FormEvent } from 'react';
import { useParams, useNavigate, useLocation, useSearchParams, useBlocker } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useProfile } from '../hooks/useProfile';
import { useSession } from '../hooks/useSession';
import { ConflictNotice } from '../components/ConflictNotice';
import { BackLink, Button, EmptyState, Skeleton, ConfirmDialog, FieldError, DateTimePicker } from '../components/ui';
import { GameSelect } from '../components/games/GameSelect';
import {
  useCreateSession,
  usePatchSession,
  useDiscardSession,
  useDeleteSession,
} from '../hooks/useSessions';
import { isoToZonedValue, resolveTimeZone, zonedValueToDate } from '../lib/dateTime';
import { classifyConflict, parseConflict } from '../lib/conflict';
import { consumeVoiceTranscriptPrefill } from '../lib/voicePrefill';
import {
  legalCreateRange,
  parseSessionBound,
  SESSION_MAX_DURATION_MS,
  validateManualSessionBounds,
} from '../lib/sessionBounds';
import type { SessionBoundCode } from '../lib/sessionBounds';

import styles from './SessionFormPage.module.css';

interface InitialValues {
  gameId: number | '';
  startTime: string;
  endTime: string;
}

function SessionFormSkeleton() {
  return (
    <div className={styles.container}>
      <Skeleton height={400} />
    </div>
  );
}

/**
 * Keyed by the route id so moving from add to edit (for example via the overlap
 * notice link) mounts a fresh form instead of keeping the typed values and the
 * failed create error, which then looked like a writer conflict on that session.
 */
export function SessionFormPage() {
  const { id } = useParams();
  return <SessionForm key={id ?? 'new'} />;
}

function SessionForm() {
  const { t } = useTranslation('sessions');
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEditing = !!id;
  const sessionId = Number(id);

  const [gameId, setGameId] = useState<number | ''>('');
  const [gameName, setGameName] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [initialValues, setInitialValues] = useState<InitialValues | null>(null);
  const [dismissedConflict, setDismissedConflict] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [boundCode, setBoundCode] = useState<SessionBoundCode | 'errorNeedsEnd' | 'endRequired' | null>(null);

  const { data: session, isLoading } = useSession(sessionId, isEditing);

  // The form reads and writes wall clocks in the profile timezone, the same one the lists
  // use, so a session shows the same time in the history and in its edit form whatever the
  // browser zone is. Hydration waits for the profile so it never reads the wrong zone.
  const { data: profile, isLoading: profileLoading } = useProfile();
  const timeZone = resolveTimeZone(profile?.timezone);
  const toLocalDatetime = useCallback(
    (iso: string) => isoToZonedValue(iso, timeZone),
    [timeZone],
  );
  const toInstant = useCallback(
    (value: string) => zonedValueToDate(value, timeZone) ?? new Date(Number.NaN),
    [timeZone],
  );

  const createMut = useCreateSession();
  const updateMut = usePatchSession(sessionId, session?.game_id);
  const discardMut = useDiscardSession(sessionId, session?.game_id);
  const deleteMut = useDeleteSession(session?.game_id);

  const conflict = useMemo(() => {
    if (dismissedConflict) return null;
    return parseConflict(createMut.error) ?? parseConflict(updateMut.error);
  }, [createMut.error, updateMut.error, dismissedConflict]);

  /* eslint-disable react-hooks/set-state-in-effect -- one-time form hydration from fetched session */
  useEffect(() => {
    if (profileLoading) return;
    if (session && isEditing && !initialized) {
      const initGameId = session.game_id;
      const initStart = toLocalDatetime(session.start_time);
      const initEnd = session.end_time ? toLocalDatetime(session.end_time) : '';
      setGameId(initGameId);
      setStartTime(initStart);
      if (session.end_time) setEndTime(initEnd);
      setInitialValues({ gameId: initGameId, startTime: initStart, endTime: initEnd });
      setInitialized(true);
    } else if (!isEditing && !initialized) {
      const qGameId = searchParams.get('gameId');
      const qStart = searchParams.get('startTime');
      const qEnd = searchParams.get('endTime');
      let initGameId: number | '' = '';
      if (qGameId) {
        initGameId = Number(qGameId);
        setGameId(initGameId);
      }
      const qGameName = searchParams.get('gameName');
      if (qGameName) setGameName(qGameName);
      const transcript = consumeVoiceTranscriptPrefill();
      if (transcript) setVoiceNote(transcript);
      let initStart: string;
      let initEnd = '';
      if (qStart) {
        initStart = qStart;
        setStartTime(qStart);
        if (qEnd) {
          initEnd = qEnd;
          setEndTime(qEnd);
        }
      } else {
        const range = legalCreateRange(new Date(), toLocalDatetime, toInstant);
        initStart = range.start;
        initEnd = range.end;
        setStartTime(range.start);
        setEndTime(range.end);
      }
      setInitialValues({ gameId: initGameId, startTime: initStart, endTime: initEnd });
      setInitialized(true);
    }
  }, [session, isEditing, initialized, searchParams, profileLoading, toLocalDatetime, toInstant]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const clearConflict = () => setDismissedConflict(true);

  const isDirty = Boolean(
    initialValues &&
      (gameId !== initialValues.gameId ||
        startTime !== initialValues.startTime ||
        endTime !== initialValues.endTime),
  );

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isDirty]);

  // Leaving with unsaved changes (Cancel, the back link, the sidebar, the browser back
  // button) is held by the router and confirmed in a dialog. Our own navigations after a
  // save, a delete or a discard set `leaving` first so they are never held.
  const leaving = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname,
  );
  const location = useLocation();
  const locationKeyRef = useRef(location.key);
  useEffect(() => {
    locationKeyRef.current = location.key;
  }, [location.key]);
  const leavingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (leavingTimer.current) clearTimeout(leavingTimer.current);
    };
  }, []);
  const goTo = (to: string | number) => {
    leaving.current = true;
    const keyBefore = locationKeyRef.current;
    if (leavingTimer.current) clearTimeout(leavingTimer.current);
    if (typeof to === 'number') navigate(to);
    else navigate(to);
    // A history step with nowhere to go (for example discard from a directly opened
    // page) does nothing. Without this the flag would stay set and the next attempt to
    // leave with unsaved changes would not be held. A history step is applied later,
    // so check after a short delay rather than right away.
    leavingTimer.current = setTimeout(() => {
      leavingTimer.current = null;
      if (locationKeyRef.current === keyBefore) leaving.current = false;
    }, 300);
  };

  const handleCancel = () => {
    if (isEditing && session) navigate(`/library/${session.game_id}`);
    else navigate(-1);
  };

  if ((isEditing && isLoading) || profileLoading) return <SessionFormSkeleton />;

  if (isEditing && session?.status === 'ONGOING') {
    return (
      <>
        <BackLink to={`/library/${session.game_id}`}>{t('ongoing.back')}</BackLink>
        <div className={styles.container}>
          <EmptyState message={t('ongoing.message')} />
        </div>
      </>
    );
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!gameId || !startTime) return;
    setDismissedConflict(false);
    createMut.reset();
    updateMut.reset();

    if (isEditing && session?.status === 'ERROR' && !endTime) {
      setBoundCode('errorNeedsEnd');
      return;
    }
    if (!endTime) {
      setBoundCode('endRequired');
      return;
    }
    const startInstant = isEditing && session
      ? new Date(session.start_time)
      : toInstant(startTime);
    // The field only shows minutes. When editing and the displayed end is the one the form was
    // filled with, send the stored instant back unchanged, seconds included. Otherwise convert
    // the wall clock, and if it falls in a repeated DST hour prefer the stored instant when
    // that instant shows the same clock.
    const storedEnd = isEditing && session?.end_time ? session.end_time : null;
    const endUntouched = storedEnd !== null && initialValues !== null && endTime === initialValues.endTime;
    const endInstant = endUntouched
      ? new Date(storedEnd)
      : (zonedValueToDate(endTime, timeZone, storedEnd) ?? new Date(Number.NaN));
    const code = validateManualSessionBounds({
      start: startInstant,
      end: endInstant,
      isCreate: !isEditing,
    });
    if (code) {
      setBoundCode(code);
      return;
    }
    setBoundCode(null);

    if (isEditing) {
      updateMut.mutate(
        { end_time: endTime ? endInstant.toISOString() : undefined },
        // To the game page, like Cancel, rather than back in history, which could be
        // the empty add form the user came from.
        { onSuccess: () => goTo(`/library/${session?.game_id ?? ''}`) },
      );
    } else {
      createMut.mutate(
        {
          game_id: Number(gameId),
          start_time: toInstant(startTime).toISOString(),
          end_time: endInstant.toISOString(),
        },
        { onSuccess: () => goTo('/') },
      );
    }
  };

  const pending =
    createMut.isPending || updateMut.isPending || discardMut.isPending || deleteMut.isPending;

  const serverCode = parseSessionBound(createMut.error) ?? parseSessionBound(updateMut.error);
  const shown = boundCode ?? serverCode;
  const isStartError = shown === 'lookback' || shown === 'futureStart';
  const isEndError = shown !== null && !isStartError;
  const isLongOpen =
    isEditing &&
    session?.status === 'ERROR' &&
    // eslint-disable-next-line react-hooks/purity -- advisory evaluated at render from stored start
    Date.now() - new Date(session.start_time).getTime() > SESSION_MAX_DURATION_MS;

  const noGame = !isEditing && !gameId;

  return (
    <>
      {isEditing && session && (
        <BackLink to={`/library/${session.game_id}`}>
          {t('ongoing.back')}
        </BackLink>
      )}
      <div className={styles.container}>
        <form className={styles.form} onSubmit={onSubmit}>
          <div className={styles.inputGroup}>
            <label htmlFor="session-game" className={styles.label}>{t('fields.game')}</label>
            <GameSelect
              id="session-game"
              value={gameId}
              onChange={(v) => { setGameId(v); clearConflict(); }}
              disabled={isEditing || pending}
              aria-label={t('fields.game')}
              initialQuery={gameName || undefined}
              fallbackName={isEditing ? session?.game.primary_name : null}
            />
            {noGame && (
              <p id="session-game-hint" className={styles.fieldHint}>
                {t('fields.gameRequired')}
              </p>
            )}
          </div>

          <div className={styles.inputGroup}>
            <label htmlFor="session-start" className={styles.label}>{t('fields.start')}</label>
            <DateTimePicker
              id="session-start"
              value={startTime}
              onChange={(next) => {
                setStartTime(next);
                setBoundCode(null);
                createMut.reset();
                updateMut.reset();
                clearConflict();
              }}
              disabled={isEditing || pending}
              invalid={isStartError}
              describedBy={
                [isStartError && 'session-start-error', isEditing && 'session-start-hint']
                  .filter(Boolean)
                  .join(' ') || undefined
              }
            />
            {isEditing && (
              <p id="session-start-hint" className={styles.fieldHint}>
                {t('fields.startLocked')}
              </p>
            )}
            {isStartError && (
              <FieldError id="session-start-error">
                {shown && t(`bounds.${shown}`)}
              </FieldError>
            )}
          </div>

          <div className={styles.inputGroup}>
            <label htmlFor="session-end" className={styles.label}>{t('fields.end')}</label>
            <DateTimePicker
              id="session-end"
              value={endTime}
              onChange={(next) => {
                setEndTime(next);
                setBoundCode(null);
                createMut.reset();
                updateMut.reset();
                clearConflict();
              }}
              disabled={pending}
              invalid={isEndError}
              describedBy={
                [isEndError && 'session-end-error', isLongOpen && 'session-long-open']
                  .filter(Boolean)
                  .join(' ') || undefined
              }
            />
            {isEndError && (
              <FieldError id="session-end-error">
                {shown && t(`bounds.${shown}`)}
              </FieldError>
            )}
            {isLongOpen && (
              <p id="session-long-open" className={styles.fieldHint}>
                {t('bounds.errorTooLong')}
              </p>
            )}
          </div>

          {isEditing && session?.notes && (
            <div className={styles.inputGroup}>
              <span className={styles.label}>{t('fields.systemNote')}</span>
              <p className={styles.notesReadonly}>{session.notes}</p>
            </div>
          )}

          {!isEditing && voiceNote && (
            <div className={styles.inputGroup}>
              <span className={styles.label}>{t('fields.transcriptPreview')}</span>
              <p className={styles.notesHint}>{t('fields.transcriptHint')}</p>
              <p className={styles.notesReadonly}>{voiceNote}</p>
            </div>
          )}

          {/* Above the buttons, where the eye is after pressing save */}
          {conflict && (
            <ConflictNotice
              conflict={conflict}
              kind={classifyConflict(conflict, isEditing ? sessionId : undefined)}
            />
          )}

          <div className={styles.actions}>
            <Button
              type="submit"
              variant="primary"
              disabled={pending || noGame}
              aria-describedby={noGame ? 'session-game-hint' : undefined}
            >
              {pending
                ? t('actions.saving')
                : isEditing
                  ? t('actions.saveChanges')
                  : t('actions.saveSession')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={handleCancel}
            >
              {t('actions.cancel')}
            </Button>
            {!isEditing && (
              <Button type="button" variant="secondary" disabled={pending} onClick={() => navigate('/voice')}>
                {t('actions.recordVoice')}
              </Button>
            )}
            {isEditing && session?.status === 'ERROR' && (
              <Button
                type="button"
                variant="secondary"
                disabled={pending}
                onClick={() => discardMut.mutate(undefined, { onSuccess: () => goTo(-1) })}
              >
                {t('actions.discard')}
              </Button>
            )}
            {isEditing && session?.status === 'COMPLETED' && (
              <Button
                type="button"
                variant="danger"
                disabled={pending}
                onClick={() => setDeleteConfirmOpen(true)}
              >
                {t('actions.delete')}
              </Button>
            )}
          </div>
        </form>

        <ConfirmDialog
          open={blocker.state === 'blocked'}
          title={t('discardConfirm.title')}
          message={t('discardConfirm.message')}
          confirmLabel={t('discardConfirm.confirm')}
          cancelLabel={t('discardConfirm.cancel')}
          onConfirm={() => blocker.proceed?.()}
          onCancel={() => blocker.reset?.()}
        />

        <ConfirmDialog
          open={deleteConfirmOpen}
          title={t('deleteConfirm.title')}
          message={t('deleteConfirm.message')}
          confirmLabel={t('deleteConfirm.confirm')}
          variant="danger"
          loading={deleteMut.isPending}
          onConfirm={() =>
            deleteMut.mutate(sessionId, {
              onSuccess: () => {
                setDeleteConfirmOpen(false);
                goTo('/');
              },
            })
          }
          onCancel={() => setDeleteConfirmOpen(false)}
        />
      </div>
    </>
  );
}
