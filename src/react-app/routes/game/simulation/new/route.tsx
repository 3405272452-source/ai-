import { useState } from 'react';
import { useNavigate } from 'react-router';
import { GameSceneSection } from '@app/components/game-shell';
import { InkButton } from '@app/components/ui/InkButton';
import { InkInput } from '@app/components/ui/InkInput';
import { InkSelect } from '@app/components/ui/InkSelect';
import { InkNotice } from '@app/components/ui/InkNotice';

export default function NewSimulationPage() {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    name: '',
    cultivationSystem: '',
    initialEra: '上古纪元',
    factions: '',
    mainConflict: '',
    styleGuide: '',
    crueltyLevel: 5,
    fortuneDensity: 5,
    deathRisk: 5,
    taboos: '',
  });

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      setError('请输入世界名称');
      return;
    }

    setSubmitting(true);
    setError('');

    const res = await fetch('/api/simulation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name,
        mode: 'template',
        worldTemplate: {
          name: form.name,
          cultivationSystem: form.cultivationSystem || '传统修仙体系',
          initialEra: form.initialEra,
          factions: form.factions
            .split(',')
            .map((f) => f.trim())
            .filter(Boolean),
          mainConflict: form.mainConflict || '天道无常，万物争渡',
          styleGuide: form.styleGuide || '古典仙侠',
          crueltyLevel: form.crueltyLevel,
          fortuneDensity: form.fortuneDensity,
          deathRisk: form.deathRisk,
          taboos: form.taboos
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        },
      }),
    });

    const json = await res.json();
    setSubmitting(false);

    if (json.success) {
      navigate(`/game/simulation/${json.data.id}`);
    } else {
      setError(json.error || '创建失败');
    }
  };

  return (
    <div className="space-y-5 p-4">
      <div>
        <h2 className="font-heading text-ink text-2xl">开辟新世界</h2>
        <p className="text-ink-secondary mt-1 text-sm">
          设定世界的基本法则，天道将据此演化万物
        </p>
      </div>

      {error && <InkNotice tone="warning">{error}</InkNotice>}

      <GameSceneSection>
        <div className="space-y-4">
          <div>
            <label className="text-ink mb-1 block text-sm">世界名称</label>
            <InkInput
              value={form.name}
              onChange={(e) =>
                setForm((f) => ({ ...f, name: e.target.value }))
              }
              placeholder="如：九州修真界"
            />
          </div>

          <div>
            <label className="text-ink mb-1 block text-sm">修炼体系</label>
            <InkInput
              value={form.cultivationSystem}
              onChange={(e) =>
                setForm((f) => ({ ...f, cultivationSystem: e.target.value }))
              }
              placeholder="如：炼气→筑基→金丹→元婴→化神→渡劫"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-ink mb-1 block text-sm">
                残酷程度: {form.crueltyLevel}
              </label>
              <input
                type="range"
                min="1"
                max="10"
                value={form.crueltyLevel}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    crueltyLevel: parseInt(e.target.value),
                  }))
                }
                className="w-full"
              />
            </div>
            <div>
              <label className="text-ink mb-1 block text-sm">
                机缘密度: {form.fortuneDensity}
              </label>
              <input
                type="range"
                min="1"
                max="10"
                value={form.fortuneDensity}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    fortuneDensity: parseInt(e.target.value),
                  }))
                }
                className="w-full"
              />
            </div>
            <div>
              <label className="text-ink mb-1 block text-sm">
                死亡风险: {form.deathRisk}
              </label>
              <input
                type="range"
                min="1"
                max="10"
                value={form.deathRisk}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    deathRisk: parseInt(e.target.value),
                  }))
                }
                className="w-full"
              />
            </div>
          </div>

          <div>
            <label className="text-ink mb-1 block text-sm">
              势力（逗号分隔）
            </label>
            <InkInput
              value={form.factions}
              onChange={(e) =>
                setForm((f) => ({ ...f, factions: e.target.value }))
              }
              placeholder="如：天道宗, 魔门, 散修联盟"
            />
          </div>

          <div>
            <label className="text-ink mb-1 block text-sm">主要矛盾</label>
            <InkInput
              value={form.mainConflict}
              onChange={(e) =>
                setForm((f) => ({ ...f, mainConflict: e.target.value }))
              }
              placeholder="如：正邪之争，道统之辩"
            />
          </div>

          <div>
            <label className="text-ink mb-1 block text-sm">文风</label>
            <InkSelect
              value={form.styleGuide}
              onChange={(value) =>
                setForm((f) => ({ ...f, styleGuide: value }))
              }
            >
              <option value="古典仙侠">古典仙侠</option>
              <option value="黑暗残酷">黑暗残酷</option>
              <option value="轻松诙谐">轻松诙谐</option>
              <option value="史诗宏大">史诗宏大</option>
            </InkSelect>
          </div>

          <div>
            <label className="text-ink mb-1 block text-sm">
              禁忌规则（逗号分隔）
            </label>
            <InkInput
              value={form.taboos}
              onChange={(e) =>
                setForm((f) => ({ ...f, taboos: e.target.value }))
              }
              placeholder="如：不得屠戮凡人, 不得毁天灭地"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <InkButton
              variant="ghost"
              onClick={() => navigate('/game/simulation')}
            >
              取消
            </InkButton>
            <InkButton
              variant="primary"
              disabled={submitting}
              onClick={handleSubmit}
            >
              {submitting ? '正在开天辟地……' : '开辟新世界'}
            </InkButton>
          </div>
        </div>
      </GameSceneSection>
    </div>
  );
}
