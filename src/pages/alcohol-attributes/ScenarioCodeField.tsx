/**
 * 시나리오 코드 지정
 * - 코드가 있으면 보여 주기만 하고, 없으면 입력받아 확인 후 한 번만 지정한다(지정 뒤 변경 불가)
 */

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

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
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAlcoholScenarioUpdate } from '@/hooks/useAlcoholScenarios';
import type { AlcoholScenario } from '@/types/api/alcohol-scenario.api';

import { scenarioCode } from './scenario.schema';

const codeSchema = z.object({ code: scenarioCode });

export function ScenarioCodeField({
  groupId,
  scenario,
}: {
  groupId: number;
  scenario: AlcoholScenario;
}) {
  const update = useAlcoholScenarioUpdate(groupId, scenario.id);
  const [pending, setPending] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.input<typeof codeSchema>, unknown, z.output<typeof codeSchema>>({
    resolver: zodResolver(codeSchema),
    defaultValues: { code: '' },
  });
  if (scenario.code)
    return (
      <span className="rounded-md bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
        코드 {scenario.code}
      </span>
    );
  const error = errors.code?.message ?? update.error?.message;
  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(e) => void handleSubmit(({ code }) => setPending(code))(e)}
    >
      <div className="flex items-center gap-2">
        <Input
          aria-label="시나리오 코드"
          aria-invalid={!!error}
          placeholder="예: bartender-note"
          className="h-8 w-56 font-mono text-sm"
          {...register('code', { onChange: () => update.reset() })}
        />
        <Button type="submit" size="sm" variant="outline" disabled={update.isPending}>
          {update.isPending ? '지정 중…' : '코드 지정'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>코드를 지정할까요?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-mono">{pending}</span> 코드는 지정한 뒤 변경할 수 없습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pending === null) return;
                update.mutate({
                  expectedLockVersion: scenario.lockVersion,
                  title: scenario.title,
                  enabled: scenario.enabled,
                  code: pending,
                });
                setPending(null);
              }}
            >
              지정
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
