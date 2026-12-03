import { useCallback, useEffect, useReducer, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { sampleDeckCards } from '@/fixtures/deck';
import { createCommitGate } from '@/swipe/commitGate';
import {
  closeDetails,
  closeEvidence,
  commitDeckIntent,
  createInitialDeckState,
  restoreDeckSession,
  setDeckBusy,
  setGesturesEnabled,
} from '@/swipe/deckReducer';
import type { DeckCard, DeckSnapshot, DeckState, SwipeIntent } from '@/swipe/types';

type Action =
  | { type: 'SET_BUSY'; busy: boolean }
  | { type: 'REPLACE'; state: DeckState }
  | { type: 'CLOSE_EVIDENCE' }
  | { type: 'CLOSE_DETAILS' }
  | { type: 'RESTORE'; snapshot: DeckState['snapshot'] }
  | { type: 'GESTURES'; enabled: boolean };

function reducer(state: DeckState, action: Action): DeckState {
  switch (action.type) {
    case 'SET_BUSY':
      return setDeckBusy(state, action.busy);
    case 'REPLACE':
      return action.state;
    case 'CLOSE_EVIDENCE':
      return closeEvidence(state);
    case 'CLOSE_DETAILS':
      return closeDetails(state);
    case 'RESTORE':
      return restoreDeckSession(state, action.snapshot);
    case 'GESTURES':
      return setGesturesEnabled(state, action.enabled);
    default:
      return state;
  }
}

type UseDeckControllerOptions = {
  cards?: DeckCard[];
  initialSnapshot?: DeckSnapshot;
  onSnapshot?: (snapshot: DeckSnapshot, reason: 'change' | 'background') => void;
};

export function useDeckController(options: UseDeckControllerOptions = {}) {
  const cards = options.cards ?? sampleDeckCards;
  const [state, dispatch] = useReducer(reducer, options.initialSnapshot, (snapshot) => {
    const base = createInitialDeckState(cards);
    return snapshot ? { ...base, snapshot } : base;
  });
  const sessionRef = useRef(state.snapshot);
  const stateRef = useRef(state);
  const gesturesRef = useRef(state.gesturesEnabled);
  const gateRef = useRef(createCommitGate());
  const onSnapshot = options.onSnapshot;

  useEffect(() => {
    stateRef.current = state;
    gesturesRef.current = state.gesturesEnabled;
  }, [state]);

  useEffect(() => {
    sessionRef.current = state.snapshot;
    onSnapshot?.(state.snapshot, 'change');
  }, [onSnapshot, state.snapshot]);

  useEffect(() => {
    const onChange = (next: AppStateStatus) => {
      if (next === 'background' || next === 'inactive') {
        gesturesRef.current = false;
        gateRef.current.release();
        sessionRef.current = state.snapshot;
        onSnapshot?.(sessionRef.current, 'background');
        dispatch({ type: 'GESTURES', enabled: false });
        dispatch({ type: 'SET_BUSY', busy: false });
      }
      if (next === 'active') {
        gesturesRef.current = true;
        dispatch({ type: 'RESTORE', snapshot: sessionRef.current });
        dispatch({ type: 'GESTURES', enabled: true });
      }
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [onSnapshot, state.snapshot]);

  const hold = useCallback(() => {
    if (!gesturesRef.current) {
      return false;
    }
    if (!gateRef.current.hold()) {
      return false;
    }
    dispatch({ type: 'SET_BUSY', busy: true });
    return true;
  }, []);

  const commitHeld = useCallback((intent: SwipeIntent) => {
    if (!gateRef.current.isHeld() || !gesturesRef.current) {
      return false;
    }
    const result = commitDeckIntent(stateRef.current, intent);
    if (!result.ok) {
      return false;
    }
    dispatch({ type: 'REPLACE', state: result.state });
    return true;
  }, []);

  const release = useCallback(() => {
    gateRef.current.release();
    dispatch({ type: 'SET_BUSY', busy: false });
  }, []);

  const dismissEvidence = useCallback(() => {
    dispatch({ type: 'CLOSE_EVIDENCE' });
  }, []);

  const dismissDetails = useCallback(() => {
    dispatch({ type: 'CLOSE_DETAILS' });
  }, []);

  return {
    state,
    hold,
    commitHeld,
    release,
    dismissEvidence,
    dismissDetails,
  };
}
