import type {CatalogSnapshot} from '../../store/city/city';
import {useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {NavigationType, useLocation, useNavigationType} from 'react-router';
import {usePagedList} from '../../hooks/use-paged-list/use-paged-list';
import {useScrollRestoration} from '../../hooks/use-scroll-restoration/use-scroll-restoration';
import type {OfferPreview} from '../../types/offer';
import {PAGE_SIZE} from '../../course-parameters';
import OffersList from '../offers-list/offers-list';

interface PagedCatalogProps {
  children: ReactNode;
  trailing?: ReactNode;
  offers: OfferPreview[];
  listKey: string;
  shown: boolean;
  activeOfferId: string | null;
  onCardHover: (id: string | null) => void;
}

function matchesCatalog(snapshot: CatalogSnapshot | undefined, listKey: string, ids: string[]): boolean {
  return snapshot?.listKey === listKey
    && snapshot.ids.length === ids.length
    && snapshot.ids.every((id, index) => id === ids[index]);
}

function PagedCatalog({children, trailing, offers, listKey, shown, activeOfferId, onCardHover}: PagedCatalogProps) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const {visibleItems, pageCount, hasMore, sentinelRef, setPageCount, reset} = usePagedList(offers, PAGE_SIZE);
  const ids = offers.map((offer) => offer.id);
  const {snapshot: storedSnapshot, restore, clear, updateCatalog, resetRestore} = useScrollRestoration(location.key);
  const contextKey = JSON.stringify([location.key, listKey]);
  const [context, setContext] = useState(contextKey);
  // Восстанавливаем только входящий снимок. Снимок, записанный перед уходом,
  // не должен считаться несовместимым во всё ещё смонтированном PUSH-экране.
  const [snapshot, setSnapshot] = useState(storedSnapshot);
  useLayoutEffect(() => {
    updateCatalog({listKey, ids, pageCount});
  }, [updateCatalog, listKey, ids, pageCount]);
  const [prepared, setPrepared] = useState(false);
  const incomingSnapshot = context === contextKey ? snapshot : storedSnapshot;
  const compatible = navigationType === NavigationType.Pop && matchesCatalog(incomingSnapshot, listKey, ids);
  const [restoring, setRestoring] = useState(compatible);
  if (!prepared || context !== contextKey) {
    setPrepared(true);
    setContext(contextKey);
    setSnapshot(storedSnapshot);
    reset();
    if (compatible) {
      setPageCount(incomingSnapshot?.pageCount ?? 1);
    }
    setRestoring(compatible);
  }
  const restoreContextRef = useRef(contextKey);
  const replayRef = useRef(false);
  useLayoutEffect(() => () => {
    replayRef.current = true;
  }, []);
  useLayoutEffect(() => {
    if (restoreContextRef.current !== contextKey) {
      restoreContextRef.current = contextKey;
      resetRestore();
    }
  }, [contextKey, resetRestore]);
  useLayoutEffect(() => {
    // Здесь карточки нужной порции уже находятся в DOM. Sentinel подключается
    // следующим commit, чтобы не принять старое пересечение до scrollTo.
    // Activity replays effects without resetting local state. The departure
    // snapshot was captured after the original incoming snapshot was prepared.
    const revealing = replayRef.current;
    const nextSnapshot = revealing ? storedSnapshot : incomingSnapshot;
    const canRestore = revealing
      ? navigationType === NavigationType.Pop && matchesCatalog(nextSnapshot, listKey, ids)
      : compatible;
    if (revealing && canRestore && nextSnapshot) {
      const restoredPageCount = Math.max(1, Math.min(nextSnapshot.pageCount, Math.ceil(offers.length / PAGE_SIZE)));
      if (pageCount !== restoredPageCount) {
        // Keep the replay pending: scroll only after the saved portions commit.
        setPageCount(restoredPageCount);
        setRestoring(true);
        return;
      }
    }
    replayRef.current = false;
    if (revealing) {
      if (!canRestore) {
        reset();
      }
      setRestoring(canRestore);
      resetRestore();
    }
    restore(canRestore && nextSnapshot ? nextSnapshot.scrollY : 0, canRestore ? '' : location.hash);
    if (nextSnapshot && !canRestore) {
      clear();
    }
  }, [clear, compatible, restore, incomingSnapshot, storedSnapshot, location.hash, contextKey, resetRestore, navigationType, listKey, ids, reset, pageCount, setPageCount, offers.length]);

  useLayoutEffect(() => {
    // После POP новую порцию разрешает следующий жест пользователя, а не
    // пересечение sentinel, вызванное самим восстановлением окна.
    const resume = () => {
      setRestoring(false);
    };
    // scrollTo/scrollIntoView уже выполнены предыдущим layout effect. Их событие
    // не включает observer, пока реальная координата окна не изменится.
    const restoredY = window.scrollY;
    const resumeAfterScroll = () => {
      if (window.scrollY !== restoredY) {
        resume();
      }
    };
    window.addEventListener('scroll', resumeAfterScroll);
    window.addEventListener('pointerdown', resume, {once: true});
    window.addEventListener('wheel', resume, {once: true});
    window.addEventListener('touchmove', resume, {once: true});
    window.addEventListener('keydown', resume, {once: true});
    return () => {
      window.removeEventListener('scroll', resumeAfterScroll);
      window.removeEventListener('pointerdown', resume);
      window.removeEventListener('wheel', resume);
      window.removeEventListener('touchmove', resume);
      window.removeEventListener('keydown', resume);
    };
  }, [contextKey]);

  if (!shown) {
    return null;
  }
  return (
    <section className="places places-layout__list">
      {children}
      {offers.length > 0 && <OffersList offers={visibleItems} transitionContext="main" activeOfferId={activeOfferId} onCardHover={onCardHover} />}
      {trailing}
      {hasMore && !restoring && <div ref={sentinelRef} className="catalog-sentinel" aria-hidden="true" />}
    </section>
  );
}

export default PagedCatalog;
