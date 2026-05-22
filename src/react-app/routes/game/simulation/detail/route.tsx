import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { GameSceneSection } from '@app/components/game-shell';
import { InkButton } from '@app/components/ui/InkButton';
import { InkCard } from '@app/components/ui/InkCard';
import { InkBadge } from '@app/components/ui/InkBadge';
import { InkDivider } from '@app/components/ui/InkDivider';
import { InkNotice } from '@app/components/ui/InkNotice';
import { InkTabs } from '@app/components/ui/InkTabs';

interface WorldEvent {
  id: string;
  eventType: string;
  worldTime: string;
  publicSummary: string;
  participants: string[];
  createdAt: string;
}

export default function SimulationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [sim, setSim] = useState<Record<string, unknown> | null>(null);
  const [events, setEvents] = useState<WorldEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  const loadSim = useCallback(async () => {
    const res = await fetch(`/api/simulation/${id}`);
    const json = await res.json();
    if (json.success) {
      setSim(json.data);
    }
  }, [id]);

  const loadEvents = useCallback(async () => {
    const res = await fetch(`/api/simulation/${id}/events`);
    const json = await res.json();
    if (json.success) {
      setEvents(json.data.items ?? []);
    }
  }, [id]);

  useEffect(() => {
    Promise.all([loadSim(), loadEvents()]).then(() => setLoading(false));
  }, [loadSim, loadEvents]);

  const handleAdvance = async () => {
    setAdvancing(true);
    setResult(null);
    const res = await fetch(`/api/simulation/${id}/advance`, {
      method: 'POST',
    });
    const json = await res.json();
    setResult(json.data ?? json);
    setAdvancing(false);
    await Promise.all([loadSim(), loadEvents()]);
  };

  const handlePause = async () => {
    await fetch(`/api/simulation/${id}/pause`, { method: 'POST' });
    await loadSim();
  };

  const handleResume = async () => {
    await fetch(`/api/simulation/${id}/resume`, { method: 'POST' });
    await loadSim();
  };

  const handleEnd = async () => {
    if (!confirm('确定要结束此模拟吗？结束后无法恢复。')) return;
    await fetch(`/api/simulation/${id}/end`, { method: 'POST' });
    await loadSim();
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <p className="text-ink-secondary">正在推演天机……</p>
      </div>
    );
  }

  if (!sim) {
    return (
      <div className="p-4">
        <InkNotice tone="warning">模拟不存在</InkNotice>
      </div>
    );
  }

  const status = sim.status as string;
  const isActive = status === 'active';
  const isPaused = status === 'paused';
  const isEnded = status === 'ended';

  const eventTypeLabel = (t: string) => {
    const labels: Record<string, string> = {
      random_encounter: '偶遇',
      resource_discovery: '机缘',
      conflict: '冲突',
      breakthrough_attempt: '突破',
      rumor_spread: '传闻',
      sect_event: '宗门',
      betrayal: '背叛',
    };
    return labels[t] ?? t;
  };

  return (
    <div className="space-y-5 p-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading text-ink text-2xl">
            {sim.name as string}
          </h2>
          <div className="text-ink-secondary mt-1 flex items-center gap-2 text-sm">
            <InkBadge
              tone={
                isActive ? 'accent' : isPaused ? 'warning' : ('default' as const)
              }
            >
              {isActive ? '运行中' : isPaused ? '已暂停' : '已结束'}
            </InkBadge>
            <span>
              {sim.currentWorldTime as string} · 第 {sim.currentRound as number}{' '}
              回合
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          {isActive && (
            <>
              <InkButton variant="outline" onClick={handlePause}>
                暂停
              </InkButton>
              <InkButton
                variant="primary"
                disabled={advancing}
                onClick={handleAdvance}
              >
                {advancing ? '天道运转中……' : '推进一回合'}
              </InkButton>
            </>
          )}
          {isPaused && (
            <>
              <InkButton variant="primary" onClick={handleResume}>
                继续
              </InkButton>
              <InkButton variant="ghost" onClick={handleEnd}>
                结束模拟
              </InkButton>
            </>
          )}
        </div>
      </div>

      {/* Advance result */}
      {result && (
        <GameSceneSection>
          <div className="space-y-2">
            <p className="text-ink text-sm font-semibold">
              回合 {(result as Record<string, unknown>).round as number} —{' '}
              {(result as Record<string, unknown>).worldTime as string}
            </p>
            <p className="text-ink-secondary text-xs">
              触发事件: {(result as Record<string, unknown>).eventsTriggered as number} 个
            </p>
            {(
              (result as Record<string, unknown>).narrative as string[]
            )?.map((n: string, i: number) => (
              <p key={i} className="text-ink/80 text-sm">
                {n}
              </p>
            ))}
          </div>
        </GameSceneSection>
      )}

      {/* World Chronicle */}
      <GameSceneSection>
        <h3 className="text-ink mb-3 text-lg font-semibold">世界大事记</h3>
        <div className="text-ink/80 max-h-64 overflow-y-auto whitespace-pre-wrap text-sm">
          {(sim.worldChronicle as string) || '天地初开，万物未生……'}
        </div>
      </GameSceneSection>

      {/* Events */}
      <GameSceneSection>
        <h3 className="text-ink mb-3 text-lg font-semibold">事件记录</h3>
        {events.length === 0 ? (
          <p className="text-ink-secondary text-sm">尚无事件记录</p>
        ) : (
          <div className="space-y-2">
            {events.map((event) => (
              <InkCard key={event.id}>
                <div className="flex items-start gap-3">
                  <InkBadge>{eventTypeLabel(event.eventType)}</InkBadge>
                  <div className="min-w-0 flex-1">
                    <p className="text-ink/80 text-sm">
                      {event.publicSummary.slice(0, 200)}
                    </p>
                    <p className="text-ink-secondary mt-1 text-xs">
                      {event.worldTime} ·{' '}
                      {event.participants?.length ?? 0} 人参与
                    </p>
                  </div>
                </div>
              </InkCard>
            ))}
          </div>
        )}
      </GameSceneSection>
    </div>
  );
}
