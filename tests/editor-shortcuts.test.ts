import {describe,expect,it} from 'vitest'
import {editorShortcut,isTap} from '../src/client/editor-shortcuts.ts'
describe('editor keyboard and pointer policy',()=>{
  it('maps edit shortcuts without stealing Tab or IME',()=>{
    expect(editorShortcut({key:'F2'})).toBe('rename')
    expect(editorShortcut({key:'/'})).toBe('pickNode')
    expect(editorShortcut({key:'/',ctrlKey:true})).toBeUndefined()
    expect(editorShortcut({key:'/',isComposing:true})).toBeUndefined()
    expect(editorShortcut({key:'Enter'})).toBe('addSibling')
    expect(editorShortcut({key:'Insert'})).toBe('addChild')
    expect(editorShortcut({key:'Tab'})).toBeUndefined()
    expect(editorShortcut({key:'Tab'},true)).toBe('addChild')
    expect(editorShortcut({key:'Tab',shiftKey:true},true)).toBe('promote')
    expect(editorShortcut({key:'Tab',isComposing:true},true)).toBeUndefined()
    expect(editorShortcut({key:'ArrowLeft'},true)).toBe('navigateLeft')
    expect(editorShortcut({key:'Enter',isComposing:true})).toBeUndefined()
    expect(editorShortcut({key:'s',metaKey:true})).toBe('save')
    expect(editorShortcut({key:'Z',ctrlKey:true,shiftKey:true})).toBe('redo')
    expect(editorShortcut({key:'z',ctrlKey:true,altKey:true})).toBeUndefined()
  })
  it('rejects pan or multipointer gestures as taps',()=>{
    expect(isTap({x:0,y:0},{x:3,y:4},false)).toBe(true)
    expect(isTap({x:0,y:0},{x:9,y:0},false)).toBe(false)
    expect(isTap({x:0,y:0},{x:0,y:0},true)).toBe(false)
  })
})
