import { useState } from 'react';
import { useNavigate } from 'react-router';
import { GameSceneSection } from '@app/components/game-shell';
import { InkButton } from '@app/components/ui/InkButton';
import { InkInput } from '@app/components/ui/InkInput';
import { InkNotice } from '@app/components/ui/InkNotice';

export default function ImportNovelPage() {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [crueltyLevel, setCrueltyLevel] = useState(5);
  const [fortuneDensity, setFortuneDensity] = useState(5);
  const [deathRisk, setDeathRisk] = useState(5);

  const handleSubmit = async () => {
    if (!title.trim()) {
      setError('请输入小说名称');
      return;
    }
    if (text.trim().length < 100) {
      setError('请输入至少100字的小说内容');
      return;
    }

    setSubmitting(true);
    setError('');

    const res = await fetch('/api/simulation/import-novel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        text: text.trim(),
        crueltyLevel,
        fortuneDensity,
        deathRisk,
      }),
    });

    const json = await res.json();
    setSubmitting(false);

    if (json.success) {
      navigate(`/game/simulation/${json.data.simulation.id}`);
    } else {
      setError(json.error || '导入失败');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError('文件大小不能超过5MB');
      return;
    }

    if (!title && file.name) {
      setTitle(file.name.replace(/\.(txt|md)$/i, ''));
    }

    const reader = new FileReader();
    reader.onload = () => {
      setText(reader.result as string);
    };
    reader.onerror = () => {
      setError('文件读取失败');
    };
    reader.readAsText(file);
  };

  const charCount = text.length;

  return (
    <div className="space-y-5 p-4">
      <div>
        <h2 className="font-heading text-ink text-2xl">小说导入</h2>
        <p className="text-ink-secondary mt-1 text-sm">
          上传修仙小说，天道将自动提取角色、势力和世界观，生成模拟世界
        </p>
      </div>

      {error && <InkNotice tone="warning">{error}</InkNotice>}

      <GameSceneSection>
        <div className="space-y-4">
          <div>
            <label className="text-ink mb-1 block text-sm">小说名称</label>
            <InkInput
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="如：凡人修仙传"
            />
          </div>

          <div>
            <label className="text-ink mb-1 block text-sm">
              上传文件（.txt, .md, 最大5MB）
            </label>
            <input
              type="file"
              accept=".txt,.md,.text"
              onChange={handleFileUpload}
              className="text-ink-secondary w-full text-sm file:bg-ink/10 file:border-ink/20 file:text-ink file:mr-3 file:cursor-pointer file:rounded file:border file:px-3 file:py-1 file:text-sm"
            />
          </div>

          <div>
            <label className="text-ink mb-1 block text-sm">
              小说内容 ({charCount} 字)
            </label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="在此粘贴小说内容，或点击上方上传文件..."
              rows={15}
              className="bg-ink/5 border-ink/20 text-ink placeholder:text-ink-tertiary focus:border-ink/40 w-full resize-y rounded border p-3 text-sm outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-ink mb-1 block text-sm">
                残酷程度: {crueltyLevel}
              </label>
              <input
                type="range"
                min="1"
                max="10"
                value={crueltyLevel}
                onChange={(e) => setCrueltyLevel(parseInt(e.target.value))}
                className="w-full"
              />
            </div>
            <div>
              <label className="text-ink mb-1 block text-sm">
                机缘密度: {fortuneDensity}
              </label>
              <input
                type="range"
                min="1"
                max="10"
                value={fortuneDensity}
                onChange={(e) => setFortuneDensity(parseInt(e.target.value))}
                className="w-full"
              />
            </div>
            <div>
              <label className="text-ink mb-1 block text-sm">
                死亡风险: {deathRisk}
              </label>
              <input
                type="range"
                min="1"
                max="10"
                value={deathRisk}
                onChange={(e) => setDeathRisk(parseInt(e.target.value))}
                className="w-full"
              />
            </div>
          </div>

          <InkNotice tone="info">
            导入过程会调用AI进行实体识别和世界观提取，可能需要1-3分钟，请耐心等待。
          </InkNotice>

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
              {submitting ? '正在分析小说……' : '导入小说'}
            </InkButton>
          </div>
        </div>
      </GameSceneSection>
    </div>
  );
}
