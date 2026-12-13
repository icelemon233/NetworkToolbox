import { useEffect } from 'react';
import { X } from 'lucide-react';
import { bridge } from '../shared/bridge';
import { useAction } from '../shared/context';
import { diffRecords } from '../shared/diff';
import { historyField } from '../shared/historyDisplay';
import { row, list, date, text } from '../shared/models';
import { useModalDialog } from '../shared/dialog';
import { Button, ErrorNotice, KeyValues, RawData, Table } from '../shared/ui';

export function ComparisonResult({ pair }: { pair: readonly [string, string] }) {
  const action = useAction();
  useEffect(() => {
    void action.run(async () => {
      const [before, after] = await Promise.all(
        pair.map((id) => bridge.call('history.read', { id })),
      );
      return diffRecords(row(before).data, row(after).data);
    });
  }, [pair]);
  if (action.error) return <ErrorNotice error={action.error} />;
  if (action.busy || action.data === null)
    return (
      <p role="status" className="form-hint">
        正在比较…
      </p>
    );
  return (
    <div className="history-diff">
      <Table
        rows={list(action.data)}
        columns={[
          {
            key: 'path',
            title: '变化字段',
            render: (v) => <span title={text(v)}>{historyField(text(v))}</span>,
          },
          { key: 'before', title: '调整前' },
          { key: 'after', title: '调整后' },
        ]}
        empty="两次记录的可比较字段相同"
      />
    </div>
  );
}

export function HistoryRecordDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const dialog = useModalDialog();
  const action = useAction();
  useEffect(() => {
    void action.run(() => bridge.call('history.read', { id }));
  }, [id]);
  const record = row(action.data);
  const fields = Object.entries(row(record.data))
    .filter(
      ([k, v]) =>
        historyField(k) !== k &&
        (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'),
    )
    .slice(0, 12);
  return (
    <dialog
      className="plan-dialog history-detail"
      ref={dialog}
      aria-labelledby="history-name"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="dialog-head">
        <div>
          <h2 id="history-name">{text(record.title, '记录详情')}</h2>
          {!!record.createdAt && <p>{date(record.createdAt)}</p>}
        </div>
        <Button aria-label="关闭记录详情" className="icon-button" variant="ghost" onClick={onClose}>
          <X size={17} />
        </Button>
      </div>
      <div className="plan-content">
        {action.busy && <p role="status">正在读取…</p>}
        <ErrorNotice error={action.error} />
        {fields.length > 0 ? (
          <>
            <KeyValues
              items={fields.map(([key, value]) => [
                historyField(key),
                typeof value === 'boolean' ? (value ? '是' : '否') : text(value),
              ])}
            />
            <RawData data={record.data} label="展开完整记录" />
          </>
        ) : record.data != null ? (
          <pre className="history-json">{JSON.stringify(record.data, null, 2)}</pre>
        ) : null}
      </div>
    </dialog>
  );
}
