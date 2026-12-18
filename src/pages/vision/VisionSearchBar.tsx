import { useEffect, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isNonComposingEnterKey } from '@/lib/keyboard';

interface VisionSearchBarProps {
  keyword: string;
  onSearch: (keyword: string) => void;
  /** 검색어 옆에 두는 추가 필터 */
  children?: ReactNode;
}

/** 라벨 이름 검색 입력. 좁은 화면에서는 세로로 쌓는다 */
export function VisionSearchBar({ keyword, onSearch, children }: VisionSearchBarProps) {
  const [input, setInput] = useState(keyword);

  useEffect(() => {
    setInput(keyword);
  }, [keyword]);

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="relative flex-1">
        <Search
          className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          enterKeyHint="search"
          aria-label="라벨 이름 검색"
          placeholder="라벨에서 읽은 이름으로 검색"
          maxLength={100}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (isNonComposingEnterKey(event)) onSearch(input);
          }}
          className="h-10 pl-9"
        />
      </div>
      <div className="flex gap-3">
        {children}
        <Button type="button" className="h-10 shrink-0" onClick={() => onSearch(input)}>
          검색
        </Button>
      </div>
    </div>
  );
}
