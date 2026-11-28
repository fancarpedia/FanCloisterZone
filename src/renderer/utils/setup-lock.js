// Changing the setup of an online game with AI or web players in it (store/gameSetup.js getters
// aiLocked / webLocked): what the AI does not play, or the web app does not offer, cannot be chosen.

import { isAiRule } from '@/utils/ai-support'

/**
 * Why this rule cannot be changed away from its default (the text), or null. `vm` is the rule
 * component (its $store / $t); once a rule is off its default it can still go back.
 */
export const ruleLockReason = (vm, rule, setup) => {
  const val = setup && setup.rules ? setup.rules[rule.id] : undefined
  if (val !== undefined && val !== rule.default) return null
  if (!isAiRule(rule) && vm.$store.getters['gameSetup/aiLocked']) return vm.$t('game-setup.ai.locked')
  if (rule.options && rule.options.notOnWeb && vm.$store.getters['gameSetup/webLocked']) return vm.$t('game-setup.web.locked')
  return null
}
