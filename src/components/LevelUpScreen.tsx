import { useGameStore } from '../store/gameStore';
import type { LevelUpOption } from '../types/game';
import { useTranslation } from 'react-i18next';

export function LevelUpScreen() {
  const { t } = useTranslation();
  const gameState = useGameStore((state) => state.gameState);
  const levelUpOptions = useGameStore((state) => state.levelUpOptions);
  const selectLevelUpOption = useGameStore((state) => state.selectLevelUpOption);

  if (gameState !== 'LEVEL_UP') return null;

  const handleSelect = (option: LevelUpOption) => {
    selectLevelUpOption(option);
  };

  const renderName = (option: LevelUpOption) => {
    const weaponName = option.weaponType ? t(`weapon.${option.weaponType}`) : undefined;
    return t(option.nameKey as any, { weaponName, ...(option.nameParams || {}) });
  };
  const renderDesc = (option: LevelUpOption) => {
    const weaponName = option.weaponType ? t(`weapon.${option.weaponType}`) : undefined;
    return t(option.descriptionKey as any, { weaponName, ...(option.descriptionParams || {}) });
  };

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl">
        {/* Title */}
        <h1 className="text-4xl md:text-5xl font-bold text-center mb-8 text-yellow-400 drop-shadow-[0_0_20px_rgba(255,215,0,0.5)] animate-pulse">
          ⭐ {t('levelUp.title')} ⭐
        </h1>

        {/* Options */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {levelUpOptions.map((option, index) => (
            <button
              key={index}
              onClick={() => handleSelect(option)}
              className="bg-gradient-to-br from-purple-900/90 to-purple-950/90 border-4 border-orange-500 rounded-xl p-6 transform transition-all duration-200 hover:scale-105 hover:border-yellow-400 hover:shadow-[0_0_30px_rgba(255,215,0,0.5)] active:scale-95"
            >
              {/* Icon */}
              <div className="text-6xl mb-4 text-center">{option.icon}</div>

              {/* Name */}
              <h2 className="text-xl md:text-2xl font-bold text-yellow-300 text-center mb-2">
                {renderName(option)}
              </h2>

              {/* Description */}
              <p className="text-sm md:text-base text-gray-300 text-center leading-relaxed">
                {renderDesc(option)}
              </p>

              {/* Type Badge */}
              <div className="mt-4 text-center">
                <span
                  className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${
                    option.type === 'WEAPON'
                      ? 'bg-red-600 text-white'
                      : 'bg-blue-600 text-white'
                  }`}
                >
                  {option.type === 'WEAPON' ? t('levelUp.badge.weapon') : t('levelUp.badge.stat')}
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* Hint */}
        <p className="text-center text-gray-400 text-sm mt-6 animate-pulse">
          {t('levelUp.hint')}
        </p>
      </div>
    </div>
  );
}
