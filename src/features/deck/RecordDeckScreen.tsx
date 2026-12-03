import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  Button,
  EmptyState,
  ErrorRecoveryActions,
  ErrorState,
  Header,
  HeaderBackButton,
  LoadingState,
  Screen,
} from '@/components/ui';
import { openDocumentDeck, persistDeckProgress } from '@/knowledge/documentDeck';
import { openKnowledgeEngine } from '@/knowledge/openKnowledgeEngine';
import type { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import type { DeckCard, DeckSnapshot } from '@/swipe/types';
import { DeckSession } from '@/features/deck/DeckScreen';

export function RecordDeckScreen() {
  const { documentId } = useLocalSearchParams<{ documentId: string | string[] }>();
  const resolvedId = typeof documentId === 'string' ? documentId : documentId?.[0];
  const [boot, setBoot] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reloadSeq, setReloadSeq] = useState(0);
  const [title, setTitle] = useState('Record');
  const [cards, setCards] = useState<DeckCard[]>([]);
  const [initialSnapshot, setInitialSnapshot] = useState<DeckSnapshot | undefined>(undefined);
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const knowledgeRef = useRef<PersonalKnowledge | null>(null);
  const closeRef = useRef<(() => Promise<void>) | null>(null);
  const saveQueue = useRef(Promise.resolve());

  useEffect(() => {
    if (!resolvedId) {
      return;
    }
    let cancelled = false;
    openKnowledgeEngine()
      .then(async (opened) => {
        const deck = await openDocumentDeck(opened.knowledge, resolvedId);
        if (cancelled) {
          await opened.close();
          return;
        }
        if (!deck) {
          await opened.close();
          setBoot('error');
          return;
        }
        knowledgeRef.current = opened.knowledge;
        closeRef.current = opened.close;
        setActiveDocumentId(resolvedId);
        setTitle(deck.title);
        setCards(deck.cards);
        setInitialSnapshot(deck.snapshot);
        setBoot('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setBoot('error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [resolvedId, reloadSeq]);

  useEffect(() => {
    return () => {
      void saveQueue.current.then(() => closeRef.current?.());
    };
  }, []);

  const onSnapshot = useCallback((snapshot: DeckSnapshot, reason: 'change' | 'background') => {
    const knowledge = knowledgeRef.current;
    const id = activeDocumentId;
    if (!knowledge || !id) {
      return;
    }
    const status = snapshot.completed ? 'completed' : reason === 'background' ? 'interrupted' : 'active';
    saveQueue.current = saveQueue.current
      .then(() => persistDeckProgress(knowledge, id, snapshot, status))
      .catch(() => undefined);
  }, [activeDocumentId]);

  if (!resolvedId) {
    return (
      <Screen header={<Header title="Read" leading={<HeaderBackButton accessibilityLabel="Back" />} />}>
        <EmptyState
          title="No document selected"
          message="Open one from your library first."
          action={<Button label="Open library" onPress={() => router.push('/library')} />}
        />
      </Screen>
    );
  }

  if (boot === 'loading') {
    return (
      <Screen header={<Header title="Read" leading={<HeaderBackButton accessibilityLabel="Back" />} />}>
        <LoadingState message="Preparing this document…" />
      </Screen>
    );
  }

  if (boot === 'error') {
    return (
      <Screen header={<Header title="Read" leading={<HeaderBackButton accessibilityLabel="Back" />} />}>
        <ErrorState
          title="This document is unavailable"
          message="This document could not be opened for reading on this device."
          action={
            <ErrorRecoveryActions
              showLibrary
              documentId={resolvedId}
              errorKind="load"
              onRetry={() => {
                setBoot('loading');
                setReloadSeq((value) => value + 1);
              }}
            />
          }
        />
      </Screen>
    );
  }

  return (
    <DeckSession
      title={title}
      cards={cards}
      documentId={activeDocumentId}
      initialSnapshot={initialSnapshot}
      onSnapshot={onSnapshot}
    />
  );
}