import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  bulkSelectionState,
  canCancelScheduled,
  canEmptyFolder,
  hidesStar,
  isDeleteForever,
  MAX_FILTER_AUTOLOAD,
  MOVE_TARGETS,
  primaryActionFor,
  shouldAutoLoadFiltered,
} from '../src/components/list/logic.ts';

describe('list logic', () => {
  it('allows delete forever only in trash (spam delete moves to trash)', () => {
    assert.equal(isDeleteForever('trash'), true);
    assert.equal(isDeleteForever('spam'), false);
    assert.equal(isDeleteForever('inbox'), false);
    assert.equal(isDeleteForever('archive'), false);
  });

  it('computes primaryActionFor for every folder including snoozed and scheduled', () => {
    assert.deepEqual(primaryActionFor('inbox'), { target: 'archive', labelKey: 'list.archive', icon: 'archive' });
    assert.deepEqual(primaryActionFor('archive'), { target: 'inbox', labelKey: 'list.moveTo', icon: 'inbox' });
    assert.deepEqual(primaryActionFor('snoozed'), { target: 'inbox', labelKey: 'list.moveTo', icon: 'inbox' });
    assert.deepEqual(primaryActionFor('scheduled'), { target: 'drafts', labelKey: 'list.cancelScheduled', icon: 'x' });
    assert.deepEqual(primaryActionFor('spam'), { target: 'inbox', labelKey: 'list.notSpam', icon: 'inbox' });
    assert.deepEqual(primaryActionFor('trash'), { target: 'inbox', labelKey: 'list.restore', icon: 'inbox' });
  });

  it('offers cancel scheduled send in both modes', () => {
    assert.equal(canCancelScheduled('scheduled', 'demo'), true);
    assert.equal(canCancelScheduled('scheduled', 'live'), true);
    assert.equal(canCancelScheduled('inbox', 'demo'), false);
    assert.deepEqual(primaryActionFor('scheduled', 'demo'), { target: 'drafts', labelKey: 'list.cancelScheduled', icon: 'x' });
    assert.deepEqual(primaryActionFor('scheduled', 'live'), { target: 'drafts', labelKey: 'list.cancelScheduled', icon: 'x' });
    assert.deepEqual(primaryActionFor('inbox', 'live'), { target: 'archive', labelKey: 'list.archive', icon: 'archive' });
    assert.deepEqual(primaryActionFor('trash', 'live'), { target: 'inbox', labelKey: 'list.restore', icon: 'inbox' });
  });

  it('hides the star in spam and trash only', () => {
    assert.equal(hidesStar('spam'), true);
    assert.equal(hidesStar('trash'), true);
    assert.equal(hidesStar('inbox'), false);
    assert.equal(hidesStar('archive'), false);
    assert.equal(hidesStar('scheduled'), false);
  });

  it('excludes spam and trash from bulk move targets', () => {
    assert.deepEqual(MOVE_TARGETS, ['inbox', 'archive']);
    assert.equal(MOVE_TARGETS.includes('spam'), false);
    assert.equal(MOVE_TARGETS.includes('trash'), false);
  });

  it('computes canEmptyFolder only for unfiltered non-empty spam or trash', () => {
    assert.equal(canEmptyFolder('trash', { count: 3 }), true);
    assert.equal(canEmptyFolder('spam', { count: 1 }), true);
    assert.equal(canEmptyFolder('trash', { count: 0 }), false);
    assert.equal(canEmptyFolder('trash', { count: 2, filter: 'unread' }), false);
    assert.equal(canEmptyFolder('trash', { count: 2, search: 'foo' }), false);
    assert.equal(canEmptyFolder('trash', { count: 2, labelId: 'l1' }), false);
    assert.equal(canEmptyFolder('inbox', { count: 5 }), false);
  });

  it('auto-loads more when a client filter hides all loaded threads up to the cap', () => {
    const base = {
      filter: 'starred',
      status: 'ready',
      filteredCount: 0,
      loadedCount: 50,
      hasMore: true,
      loadingMore: false,
      loadMoreFailed: false,
    };
    assert.equal(shouldAutoLoadFiltered(base), true);
    assert.equal(shouldAutoLoadFiltered({ ...base, filter: undefined }), false);
    assert.equal(shouldAutoLoadFiltered({ ...base, status: 'loading' }), false);
    assert.equal(shouldAutoLoadFiltered({ ...base, filteredCount: 1 }), false);
    assert.equal(shouldAutoLoadFiltered({ ...base, hasMore: false }), false);
    assert.equal(shouldAutoLoadFiltered({ ...base, loadingMore: true }), false);
    assert.equal(shouldAutoLoadFiltered({ ...base, loadMoreFailed: true }), false);
    assert.equal(shouldAutoLoadFiltered({ ...base, loadedCount: MAX_FILTER_AUTOLOAD }), false);
  });

  it('computes bulkSelectionState for unread, pinned, and important', () => {
    assert.deepEqual(bulkSelectionState([]), { anyUnread: false, allPinned: false, allImportant: false });
    assert.deepEqual(
      bulkSelectionState([
        { unreadCount: 0, isPinned: true, priority: 'high' },
        { unreadCount: 1, isPinned: true, priority: 'high' },
      ]),
      { anyUnread: true, allPinned: true, allImportant: true },
    );
    assert.deepEqual(
      bulkSelectionState([
        { unreadCount: 0, isPinned: true, priority: 'high' },
        { unreadCount: 0, isPinned: false, priority: 'normal' },
      ]),
      { anyUnread: false, allPinned: false, allImportant: false },
    );
  });
});
