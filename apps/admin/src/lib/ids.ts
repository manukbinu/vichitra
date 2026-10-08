import { nanoid } from 'nanoid';

/**
 * Content ids match the shared `Id` schema: one lowercase letter, underscore, 6–24
 * URL-safe characters (nanoid's default alphabet is A–Z a–z 0–9 _ -).
 */
export const newDesignId = () => `d_${nanoid(12)}`;
export const newPostId = () => `p_${nanoid(12)}`;
export const newFaqId = () => `f_${nanoid(10)}`;
/** 10 URL-safe characters for media directories (see newAssetPath). */
export const newAssetId = () => nanoid(10);
