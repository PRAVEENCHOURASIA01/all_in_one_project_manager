export const plainText = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
