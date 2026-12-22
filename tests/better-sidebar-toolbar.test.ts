import { describe, expect, it } from 'vitest'
import { sidebarToolbarState } from '../src/client/better-sidebar.tsx'

describe('Better Sidebar toolbar state mapping', () => {
  it('suppresses preview-mode saved/saving states so reading autosave does not reload the tab', () => {
    expect(sidebarToolbarState({
      dirty: false,
      editing: false,
      saving: false,
      saveState: 'saved',
      editable: true,
    })).toEqual({
      modes: false,
      mode: 'preview',
      dirty: false,
      editable: false,
      saveState: 'idle',
    })

    expect(sidebarToolbarState({
      dirty: true,
      editing: false,
      saving: true,
      saveState: 'saving',
      editable: true,
    })).toEqual({
      modes: false,
      mode: 'preview',
      dirty: true,
      editable: false,
      saveState: 'idle',
    })
  })

  it('preserves failed saveState in preview mode and full saveState in edit mode', () => {
    expect(sidebarToolbarState({
      dirty: false,
      editing: false,
      saving: false,
      saveState: 'failed',
      editable: true,
    }).saveState).toBe('failed')

    expect(sidebarToolbarState({
      dirty: false,
      editing: true,
      saving: false,
      saveState: 'saved',
      editable: true,
    })).toEqual({
      modes: false,
      mode: 'edit',
      dirty: false,
      editable: false,
      saveState: 'saved',
    })
  })
})
