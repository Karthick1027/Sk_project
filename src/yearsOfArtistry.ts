const today = new Date();
// Professional work began in July 2022.
export const yearsOfArtistry = today.getFullYear() - 2022 - (today.getMonth() < 6 ? 1 : 0);
