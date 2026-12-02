import {useLayoutEffect, useState} from 'react';
import {NavigationType, useLocation, useNavigationType} from 'react-router';
import {usePagedList} from '../../hooks/use-paged-list/use-paged-list';
import {useScrollRestoration} from '../../hooks/use-scroll-restoration/use-scroll-restoration';
import type {OfferPreview} from '../../types/offer';
import {PAGE_SIZE} from '../../variant';
import OffersList from '../offers-list/offers-list';

interface PagedCatalogProps {
  offers: OfferPreview[];
  listKey: string;
  shown: boolean;
  activeOfferId: string | null;
  onCardHover: (id: string | null) => void;
}

function PagedCatalog({offers, listKey, shown, activeOfferId, onCardHover}: PagedCatalogProps) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const {visibleItems, pageCount, hasMore, sentinelRef, setPageCount} = usePagedList(offers, PAGE_SIZE);
  const ids = offers.map((offer) => offer.id);
  const {snapshot: storedSnapshot, restore, clear, updateCatalog} = useScrollRestoration(location.key);
  // Восстанавливаем только входящий снимок. Снимок, записанный перед уходом,
  // не должен считаться несовместимым во всё ещё смонтированном PUSH-экране.
  const [snapshot] = useState(storedSnapshot);
  useLayoutEffect(() => {
    updateCatalog({listKey, ids, pageCount});
  }, [updateCatalog, listKey, ids, pageCount]);
  const [prepared, setPrepared] = useState(false);
  const compatible = navigationType === NavigationType.Pop && snapshot?.listKey === listKey && JSON.stringify(snapshot.ids) === JSON.stringify(ids);
  const [restoring, setRestoring] = useState(compatible);
  if (!prepared) {
    setPrepared(true);
    if (compatible) {
      setPageCount(snapshot.pageCount);
    }
  }
  useLayoutEffect(() => {
    // Здесь карточки нужной порции уже находятся в DOM. Sentinel подключается
    // следующим commit, чтобы не принять старое пересечение до scrollTo.
    restore(compatible ? snapshot.scrollY : 0, compatible ? '' : location.hash);
    if (snapshot && !compatible) {
      clear();
    }
  }, [clear, compatible, restore, snapshot, location.hash]);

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
  }, []);

  if (!shown) {
    return null;
  }
  return (
    <>
      {offers.length > 0 && <OffersList offers={visibleItems} transitionContext="main" activeOfferId={activeOfferId} onCardHover={onCardHover} />}
      {hasMore && !restoring && <div ref={sentinelRef} className="catalog-sentinel" aria-hidden="true" />}
    </>
  );
}

export default PagedCatalog;
