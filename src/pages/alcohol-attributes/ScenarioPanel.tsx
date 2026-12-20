/**
 * 시나리오 상세 (시나리오 탭 오른쪽)
 * - 기본은 앱에 적용 중인 버전을 보여주고, 버전 드롭다운으로 다른 버전을 본다. 게시된 버전은 읽기 전용이다
 * - 주요 버튼 하나가 상황에 따라 새 버전 만들기 → 새 버전 이어서 편집 → 게시로 바뀐다
 * - 설정(이름·코드)·앱 노출·새 버전 삭제는 ⋯ 메뉴에 둔다
 */

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MoreHorizontal } from 'lucide-react';
import { z } from 'zod';

import { FormField } from '@/components/common/FormField';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAttributeDefinitions } from '@/hooks/useAlcoholAttributes';
import {
  useAlcoholScenarioDetail,
  useAlcoholScenarioDraftCreate,
  useAlcoholScenarioDraftDelete,
  useAlcoholScenarioPublish,
  useAlcoholScenarioSave,
  useAlcoholScenarioUpdate,
  useAlcoholScenarioVersion,
} from '@/hooks/useAlcoholScenarios';
import type { AttributeGroup } from '@/types/api/alcohol-attribute.api';
import type {
  AlcoholScenario,
  AlcoholScenarioQuestion,
  AlcoholScenarioVersion,
} from '@/types/api/alcohol-scenario.api';

import { TabBar } from '@/components/common/TabBar';
import { useTastingGroupList } from '@/hooks/useTastingGroups';
import { CATEGORY_GROUP_LABELS } from '@/types/api';

import { ScenarioOutline } from './ScenarioOutline';
import { ScenarioPreview } from './ScenarioPreview';
import { ScenarioQuestionDialog } from './ScenarioQuestionDialog';
import { knownChoicesOf } from './scenario-question';
import { scenarioCreateSchema } from './scenario.schema';
import { ScenarioCodeField } from './variants/a/AttributeScenarioPanel';

type Confirm = 'publish' | 'delete' | 'toggle';

export function ScenarioPanel({
  group,
  scenarioId,
  versionId,
  onVersionChange,
}: {
  group: AttributeGroup;
  scenarioId: number;
  versionId?: number;
  /** undefined면 기본 버전(적용 중)으로 돌아간다 */
  onVersionChange: (versionId?: number) => void;
}) {
  const detail = useAlcoholScenarioDetail(group.id, scenarioId);
  const definitions = useAttributeDefinitions();
  const scenario = detail.data?.scenario;
  const versions = [...(detail.data?.versions ?? [])].sort((a, b) => b.versionNo - a.versionNo);
  const draft = versions.find((v) => v.status === 'DRAFT');
  const applied = versions.find((v) => v.id === scenario?.activeVersionId);
  const viewing = versions.find((v) => v.id === versionId) ?? applied ?? draft ?? versions[0];
  const version = useAlcoholScenarioVersion(group.id, scenarioId, viewing?.id ?? 0);

  const update = useAlcoholScenarioUpdate(group.id, scenarioId);
  const publish = useAlcoholScenarioPublish(group.id, scenarioId, viewing?.id ?? 0);
  const createDraft = useAlcoholScenarioDraftCreate(group.id, scenarioId);
  const deleteDraft = useAlcoholScenarioDraftDelete(group.id, scenarioId);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tab, setTab] = useState<'questions' | 'preview'>('questions');
  // undefined: 닫힘, null: 새 질문
  const [editing, setEditing] = useState<AlcoholScenarioQuestion | null | undefined>(undefined);
  const save = useAlcoholScenarioSave(group.id, scenarioId, viewing?.id ?? 0);
  const tastingGroups = useTastingGroupList();
  const groupAttributes = (definitions.data ?? []).filter((a) => a.groupId === group.id);
  const known = (source: string) =>
    knownChoicesOf(source, groupAttributes, {
      categories: Object.entries(CATEGORY_GROUP_LABELS).map(([value, label]) => ({ value, label })),
      tastingGroups: (tastingGroups.data?.groups ?? []).map((g) => ({
        value: g.code,
        label: g.name,
      })),
    });

  if (detail.isError)
    return (
      <div role="alert" className="flex items-center gap-2 py-8 text-sm text-destructive">
        시나리오를 불러오지 못했습니다.
        <Button variant="outline" size="sm" onClick={() => void detail.refetch()}>
          다시 시도
        </Button>
      </div>
    );
  if (!scenario || !viewing)
    return <p className="py-12 text-center text-sm text-muted-foreground">불러오는 중…</p>;

  const isDraft = viewing.status === 'DRAFT';
  const questionCount = version.data?.definition.questions.length;
  const label = (v: AlcoholScenarioVersion) =>
    `v${v.versionNo}${versionState(v, scenario, applied) ? ` · ${versionState(v, scenario, applied)}` : ''}`;
  const lockParams = {
    expectedScenarioLockVersion: scenario.lockVersion,
    expectedLockVersion: viewing.lockVersion,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="truncate text-lg font-semibold">{scenario.title}</h2>
          <StatusBadge version={viewing} scenario={scenario} hasApplied={Boolean(applied)} />
          <Select
            value={String(viewing.id)}
            onValueChange={(value) => onVersionChange(Number(value))}
          >
            <SelectTrigger aria-label="버전" className="h-8 w-auto gap-2 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {versions.map((v) => (
                <SelectItem key={v.id} value={String(v.id)}>
                  {label(v)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex gap-2">
          {isDraft ? (
            <Button
              disabled={!questionCount || publish.isPending}
              onClick={() => setConfirm('publish')}
            >
              게시
            </Button>
          ) : draft ? (
            <Button onClick={() => onVersionChange(draft.id)}>새 버전 이어서 편집</Button>
          ) : (
            <Button
              disabled={createDraft.isPending}
              onClick={() =>
                createDraft.mutate(
                  {
                    expectedScenarioLockVersion: scenario.lockVersion,
                    sourceVersionId: viewing.id,
                  },
                  { onSuccess: (data) => onVersionChange(data.version.id) }
                )
              }
            >
              새 버전 만들기
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="시나리오 메뉴">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>설정</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfirm('toggle')}>
                앱 노출 {scenario.enabled ? '끄기' : '켜기'}
              </DropdownMenuItem>
              {draft && versions.length > 1 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onSelect={() => setConfirm('delete')}
                  >
                    새 버전 삭제
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {version.isError ? (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          질문을 불러오지 못했습니다.
          <Button variant="outline" size="sm" onClick={() => void version.refetch()}>
            다시 시도
          </Button>
        </div>
      ) : !version.data || definitions.isPending ? (
        <p className="py-8 text-center text-sm text-muted-foreground">질문을 불러오는 중…</p>
      ) : (
        <>
          <TabBar
            tabs={[
              { value: 'questions', label: '질문' },
              { value: 'preview', label: '미리보기' },
            ]}
            value={tab}
            onChange={setTab}
            ariaLabel="시나리오 내용"
          />
          <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === 'questions' ? (
              <ScenarioOutline
                definition={version.data.definition}
                attributes={definitions.data ?? []}
                onSelect={isDraft ? (question) => setEditing(question) : undefined}
                onAdd={isDraft ? () => setEditing(null) : undefined}
              />
            ) : (
              <ScenarioPreview
                key={version.data.version.lockVersion}
                groupId={group.id}
                scenarioId={scenarioId}
                version={version.data}
                attributes={definitions.data ?? []}
              />
            )}
          </div>
          {editing !== undefined && (
            <ScenarioQuestionDialog
              definition={version.data.definition}
              question={editing}
              attributes={groupAttributes}
              known={known}
              saving={save.isPending}
              error={save.error?.message}
              onClose={() => {
                save.reset();
                setEditing(undefined);
              }}
              onSave={(definition) =>
                save.mutate(
                  { expectedLockVersion: version.data!.version.lockVersion, definition },
                  {
                    onSuccess: () => setEditing(undefined),
                    // 다른 곳에서 바뀌었으면 최신 lockVersion을 다시 받아 둔다. 입력은 Dialog에 남는다.
                    onError: () => void version.refetch(),
                  }
                )
              }
            />
          )}
        </>
      )}

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === 'publish'
                ? '게시할까요?'
                : confirm === 'delete'
                  ? '새 버전을 삭제할까요?'
                  : `앱 노출을 ${scenario.enabled ? '끌' : '켤'}까요?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === 'publish'
                ? '앱에 바로 반영되고, 게시한 버전은 고칠 수 없어요.'
                : confirm === 'delete'
                  ? '새 버전의 질문과 분기가 모두 사라져요. 적용 중인 버전은 그대로예요.'
                  : '앱에 바로 반영돼요.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirm === 'publish')
                  publish.mutate(lockParams, { onSuccess: () => onVersionChange(undefined) });
                if (confirm === 'delete' && draft)
                  deleteDraft.mutate(
                    {
                      versionId: draft.id,
                      expectedScenarioLockVersion: scenario.lockVersion,
                      expectedLockVersion: draft.lockVersion,
                    },
                    { onSuccess: () => onVersionChange(undefined) }
                  );
                if (confirm === 'toggle')
                  update.mutate({
                    expectedLockVersion: scenario.lockVersion,
                    title: scenario.title,
                    enabled: !scenario.enabled,
                    ...(scenario.code ? { code: scenario.code } : {}),
                  });
                setConfirm(null);
              }}
            >
              {confirm === 'publish'
                ? '게시'
                : confirm === 'delete'
                  ? '삭제'
                  : scenario.enabled
                    ? '끄기'
                    : '켜기'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {settingsOpen && (
        <SettingsDialog
          key={scenario.lockVersion}
          scenario={scenario}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}

/** 드롭다운 항목 뒤에 붙는 상태. 지난 게시본은 번호만 쓴다 */
function versionState(
  v: AlcoholScenarioVersion,
  scenario: AlcoholScenario,
  applied?: AlcoholScenarioVersion
) {
  if (v.status === 'DRAFT') return applied ? '새 버전' : '게시 전';
  return v.id === scenario.activeVersionId ? '앱 적용 중' : '';
}

function StatusBadge({
  version,
  scenario,
  hasApplied,
}: {
  version: AlcoholScenarioVersion;
  scenario: AlcoholScenario;
  hasApplied: boolean;
}) {
  if (version.status === 'DRAFT')
    return <Badge variant="outline">{hasApplied ? '새 버전 편집 중' : '게시 전'}</Badge>;
  if (version.id !== scenario.activeVersionId) return <Badge variant="outline">이전 버전</Badge>;
  return (
    <Badge variant={scenario.enabled ? 'default' : 'outline'}>
      {scenario.enabled ? '앱 적용 중' : '앱 노출 꺼짐'}
    </Badge>
  );
}

const titleSchema = scenarioCreateSchema.pick({ title: true });

function SettingsDialog({ scenario, onClose }: { scenario: AlcoholScenario; onClose: () => void }) {
  const update = useAlcoholScenarioUpdate(scenario.groupId, scenario.id);
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<z.input<typeof titleSchema>, unknown, z.output<typeof titleSchema>>({
    resolver: zodResolver(titleSchema),
    defaultValues: { title: scenario.title },
  });
  return (
    <Dialog open onOpenChange={(open) => !open && !update.isPending && onClose()}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>시나리오 설정</DialogTitle>
        </DialogHeader>
        <form
          id="scenario-settings"
          className="space-y-4"
          onSubmit={(e) =>
            void handleSubmit(({ title }) =>
              update.mutate(
                {
                  expectedLockVersion: scenario.lockVersion,
                  title,
                  enabled: scenario.enabled,
                  ...(scenario.code ? { code: scenario.code } : {}),
                },
                { onSuccess: onClose }
              )
            )(e)
          }
        >
          <FormField label="이름" htmlFor="scenario-title" error={errors.title?.message}>
            <Input id="scenario-title" maxLength={100} {...register('title')} />
          </FormField>
          {update.error && (
            <p role="alert" className="text-sm text-destructive">
              {update.error.message}
            </p>
          )}
        </form>
        <div className="space-y-2">
          <span className="text-sm font-medium">코드</span>
          <div>
            <ScenarioCodeField groupId={scenario.groupId} scenario={scenario} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={update.isPending}>
            취소
          </Button>
          <Button type="submit" form="scenario-settings" disabled={!isDirty || update.isPending}>
            저장
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
