import { Team, type BodyTypeId, type Role } from '../../types';

/** 角色頭像（tools/assets/heroes/build_portraits.py 從設定稿去背產生；BASE_URL 之下） */
const HERO_ART_DIR = 'assets/ui/heroes/';
const heroArtKey = (team: Team, role: Role, body: BodyTypeId): string =>
    `${team === Team.RED ? 'red' : 'blue'}_${role}_${body}`.toLowerCase();

/** 方形頭像，選主角的職業列與戰鬥技能列用 */
export const heroFacePath = (team: Team, role: Role, body: BodyTypeId): string => `${HERO_ART_DIR}${heroArtKey(team, role, body)}_face.webp`;
