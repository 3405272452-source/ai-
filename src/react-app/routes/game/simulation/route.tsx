import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { GameSceneSection } from '@app/components/game-shell';
import { InkButton } from '@app/components/ui/InkButton';
import { InkCard } from '@app/components/ui/InkCard';
import { InkBadge } from '@app/components/ui/InkBadge';

interface Simulation {
  id: string;
  name: string;
  mode: string;
  status: string;
  currentWorldTime: string;
  currentRound: number;
  createdAt: string;
}

export default function SimulationListPage() {
  const [simulations, setSimulations] = useState<Simulation[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSimulations = useCallback(async () => {
    const res = await fetch('/api/simulation');
    const json = await res.json();
    if (json.success) {
      setSimulations(json.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadSimulations();
  }, [loadSimulations]);

  const statusLabel = (s: string) => {
    switch (s) {
      case 'active':
        return '运行中';
      case 'paused':
        return '已暂停';
      case 'ended':
        return '已结束';
      default:
        return s;
    }
  };

  const statusTone = (s: string): 'accent' | 'warning' | 'default' => {
    switch (s) {
      case 'active':
        return 'accent';
      case 'paused':
        return 'warning';
      default:
        return 'default';
    }
  };

  return (
    <div className="space-y-5 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading text-ink text-2xl">天道模拟</h2>
          <p className="text-ink-secondary mt-1 text-sm">
            创建并管理你的修仙世界模拟
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/game/simulation/import-novel">
            <InkButton variant="outline">小说导入</InkButton>
          </Link>
          <Link to="/game/simulation/new">
            <InkButton variant="primary">开辟新世界</InkButton>
          </Link>
        </div>
      </div>

      {loading ? (
        <p className="text-ink-secondary text-sm">正在推演天机……</p>
      ) : simulations.length === 0 ? (
        <GameSceneSection>
          <div className="py-12 text-center">
            <p className="text-ink-secondary">尚无模拟世界</p>
            <p className="text-ink-secondary mt-2 text-sm">
              创建一个世界模板，天道将自动生成角色并推进剧情
            </p>
          </div>
        </GameSceneSection>
      ) : (
        <div className="space-y-3">
          {simulations.map((sim) => (
            <Link key={sim.id} to={`/game/simulation/${sim.id}`}>
              <InkCard className="hover:border-ink/30 transition-colors">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-ink font-semibold">{sim.name}</span>
                      <InkBadge tone={statusTone(sim.status)}>
                        {statusLabel(sim.status)}
                      </InkBadge>
                    </div>
                    <div className="text-ink-secondary mt-1 text-xs">
                      世界时间: {sim.currentWorldTime} · 第 {sim.currentRound} 回合
                    </div>
                  </div>
                  <div className="text-ink-secondary text-xs">
                    {sim.mode === 'template' ? '模板创建' : '小说导入'}
                  </div>
                </div>
              </InkCard>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
