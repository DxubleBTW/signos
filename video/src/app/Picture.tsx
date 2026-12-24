import { Icon } from '../../../src/renderer/common/Icon'

/** Stands in for the camera picture. Nobody is filmed, so the bar shows its own mark there. */
export const Picture = ({ size }: { size: 'bar' | 'big' | 'corner' }) =>
  size === 'bar' ? (
    <span className="tile">
      <Icon name="hand" />
    </span>
  ) : null
export const Video = () => null
