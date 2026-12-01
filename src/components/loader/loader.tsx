import type {JSX} from 'react';
import {UiText} from '../../const';

function Loader(): JSX.Element {
  return (
    <div className="page">
      <main className="page__main">
        <div className="container">
          <div className="loader" role="status">
            <span className="spinner" aria-hidden="true" />
            <span>{UiText.Loading}</span>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Loader;
