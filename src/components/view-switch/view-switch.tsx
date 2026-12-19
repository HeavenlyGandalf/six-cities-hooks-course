import type {Ref} from 'react';
import {UiText, ViewMode, type ViewModeValue} from '../../const';

interface ViewSwitchProps {
  ref?: Ref<HTMLDivElement>;
  value: ViewModeValue;
  onChange: (value: ViewModeValue) => void;
}

export default function ViewSwitch({ref, value, onChange}: ViewSwitchProps) {
  return (
    <div className="view-switch" role="radiogroup" aria-label={UiText.ViewLabel} ref={ref}>
      <input
        className="view-switch__input"
        type="radio"
        name="view"
        id="view-list"
        checked={value === ViewMode.List}
        onChange={() => {
          onChange(ViewMode.List);
        }}
      />
      <label className="view-switch__label" htmlFor="view-list">{UiText.ViewList}</label>
      <input
        className="view-switch__input"
        type="radio"
        name="view"
        id="view-map"
        checked={value === ViewMode.Map}
        onChange={() => {
          onChange(ViewMode.Map);
        }}
      />
      <label className="view-switch__label" htmlFor="view-map">{UiText.ViewMap}</label>
    </div>
  );
}
