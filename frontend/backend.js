import { Call, Events } from '/wails/runtime.js';

const ask = (method, ...values) => Call.ByName(`main.Planner.${method}`, ...values).catch(error => { throw new Error(plain(error)); });

function plain(error) {
  const text = String(error?.message ?? error);
  try { return JSON.parse(text).message ?? text; } catch { return text; }
}

let line = Promise.resolve();
const inTurn = work => { const turn = line.then(work); line = turn.catch(() => {}); return turn; };

export const load = () => ask('Load');
export const put = (kind, value) => { const copy = structuredClone(value); return inTurn(() => ask('Put', kind, copy)); };
export const remove = (kind, ids) => inTurn(() => ask('Remove', kind, ids));
export const setTheme = theme => ask('SetTheme', theme);
export const setBackground = background => { const copy = structuredClone(background); return inTurn(() => ask('SetBackground', copy)); };
export const setName = name => ask('SetName', name);
export const setTabs = tabs => inTurn(() => ask('SetTabs', tabs));
export const setReminders = (minutes, stay, hinted) => inTurn(() => ask('SetReminders', minutes, stay, hinted));
export const setChoices = choices => { const copy = structuredClone(choices); return inTurn(() => ask('SetChoices', copy)); };
export const press = button => ask('Press', button);
export const goBack = () => ask('GoBack');
export const remindAgain = (id, minutes) => ask('RemindAgain', id, minutes);
export const setAutostart = on => ask('SetAutostart', on);
export const chooseFiles = () => ask('ChooseFiles');
export const findFile = name => ask('FindFile', name);
export const missingFiles = paths => ask('MissingFiles', paths);
export const openFile = path => ask('OpenFile', path);
export const revealFile = path => ask('RevealFile', path);
export const openWeb = address => ask('OpenWeb', address);
export const picture = path => /^data:/.test(path) ? path : `/kept/${path.split('/').map(encodeURIComponent).join('/')}`;
export const keepPicture = (name, data) => ask('KeepPicture', name, data);
export const choosePicture = () => ask('ChoosePicture');
export const takePicture = path => ask('TakePicture', path);
export const keepDrawing = (path, svg) => ask('KeepDrawing', path, svg);
export const readDrawing = path => fetch(picture(path), { cache: 'no-store' }).then(answer => { if (!answer.ok) throw new Error('This drawing is not in your notes folder any more.'); return answer.text(); });
export const lookInside = words => ask('LookInside', words);
export const versions = id => ask('Versions', id);
export const version = (id, when) => ask('Version', id, when);
export const keepVersion = id => inTurn(() => ask('KeepVersion', id));
export const bringIn = kind => ask('BringIn', kind);
export const saveAll = () => ask('SaveAll');
export const saveNote = (id, kind, page) => inTurn(() => ask('SaveNote', id, kind, page));
export const showSaved = () => ask('ShowSaved');
export const print = (title, wide = false) => ask('Print', title, wide);
export const notesPlace = () => ask('NotesPlace');
export const chooseNotesFolder = () => ask('ChooseNotesFolder');
export const resetNotesFolder = () => ask('ResetNotesFolder');
export const openNotesFolder = () => ask('OpenNotesFolder');
export const backups = () => ask('Backups');
export const chooseBackupFolder = () => ask('ChooseBackupFolder');
export const stopBackupFolder = () => ask('StopBackupFolder');
export const chooseBackup = () => ask('ChooseBackup');
export const restore = path => ask('Restore', path);
export const on = (name, heard) => Events.On(name, event => heard(event.data));
