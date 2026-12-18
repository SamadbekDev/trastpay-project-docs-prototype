import React, { memo } from 'react';
import { NodeResizer, type NodeProps } from '@xyflow/react';
import styles from '../styles.module.css';

export interface GroupNodeData {
  label: string;
  color?: string;
  note?: string;
}

const GroupNode = memo(({ data, selected }: NodeProps) => {
  const nodeData = data as unknown as GroupNodeData;

  const nodeStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    minWidth: 200,
    minHeight: 150,
  };
  if (nodeData.color) {
    nodeStyle.borderColor = nodeData.color;
    nodeStyle.backgroundColor = `${nodeData.color}10`;
  }

  return (
    <>
      <NodeResizer
        minWidth={200}
        minHeight={150}
        isVisible={selected}
        lineClassName={styles.resizerLine}
        handleClassName={styles.resizerHandle}
      />
      <div
        className={`${styles.groupNode} ${selected ? styles.customNodeSelected : ''}`}
        style={nodeStyle}
      >
        <div className={styles.groupNodeLabel} style={nodeData.color ? { color: nodeData.color } : {}}>
          {nodeData.label}
        </div>
        {nodeData.note && <div className={styles.groupNodeNote}>{nodeData.note}</div>}
      </div>
    </>
  );
});

GroupNode.displayName = 'GroupNode';

export default GroupNode;
