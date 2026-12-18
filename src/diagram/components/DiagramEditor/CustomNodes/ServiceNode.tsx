import React, { memo } from 'react';
import { Handle, Position, NodeResizer, type NodeProps } from '@xyflow/react';
import styles from '../styles.module.css';

export interface ServiceNodeData {
  label: string;
  shape?: string;
  note?: string;
  color?: string;
}

const ServiceNode = memo(({ data, selected }: NodeProps) => {
  const nodeData = data as unknown as ServiceNodeData;
  const shape = nodeData.shape || 'rectangle';

  const getNodeClass = () => {
    const classes = [styles.customNode];
    if (selected) classes.push(styles.customNodeSelected);

    switch (shape) {
      case 'database':
        classes.push(styles.customNodeDatabase);
        break;
      case 'diamond':
        classes.push(styles.customNodeDiamond);
        break;
      case 'circle':
        classes.push(styles.customNodeCircle);
        break;
      case 'rounded':
        classes.push(styles.customNodeRounded);
        break;
    }

    return classes.join(' ');
  };

  const nodeStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    minWidth: 150,
    minHeight: 60,
  };
  if (nodeData.color) {
    nodeStyle.backgroundColor = nodeData.color;
    nodeStyle.borderColor = nodeData.color;
    nodeStyle.color = getContrastColor(nodeData.color);
  }

  return (
    <>
      <NodeResizer
        minWidth={150}
        minHeight={60}
        isVisible={selected}
        lineClassName={styles.resizerLine}
        handleClassName={styles.resizerHandle}
      />
      <div className={getNodeClass()} style={nodeStyle}>
        <Handle type="target" position={Position.Top} id="top" />
        <Handle type="target" position={Position.Left} id="left" />
        <Handle type="source" position={Position.Bottom} id="bottom" />
        <Handle type="source" position={Position.Right} id="right" />
        <div className={styles.nodeLabel}>{nodeData.label}</div>
        {nodeData.note && <div className={styles.nodeNote}>{nodeData.note}</div>}
      </div>
    </>
  );
});

ServiceNode.displayName = 'ServiceNode';

function getContrastColor(hexColor: string): string {
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substr(0, 2), 16);
  const g = parseInt(hex.substr(2, 2), 16);
  const b = parseInt(hex.substr(4, 2), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? '#000000' : '#ffffff';
}

export default ServiceNode;
