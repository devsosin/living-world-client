import { createContext, useContext } from 'react';
import { skillLabeler, type SkillLabel } from '@/domain/battle';

/** Skill names for speech bubbles; a screen that has the snapshot catalog provides `skillLabeler(catalog)`. */
export const SkillLabelContext = createContext<SkillLabel>(skillLabeler());

export const useSkillLabel = () => useContext(SkillLabelContext);
