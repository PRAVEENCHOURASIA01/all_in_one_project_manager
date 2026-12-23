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
export const backups = () => ask('Backups');
export const chooseBackupFolder = () => ask('ChooseBackupFolder');
export const stopBackupFolder = () => ask('StopBackupFolder');
export const chooseBackup = () => ask('ChooseBackup');
export const restore = path => ask('Restore', path);
export const on = (name, heard) => Events.On(name, event => heard(event.data));
