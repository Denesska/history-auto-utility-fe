import { FabAction, FabActionService } from './fab-action.service';

const action = (ariaLabelKey: string): FabAction => ({ run: () => undefined, ariaLabelKey });

describe('FabActionService: what the shell "+" does', () => {
  const trip = action('trip');
  const page = action('page');
  let service: FabActionService;

  beforeEach(() => (service = new FabActionService()));

  it('is disabled with neither a page action nor a takeover', () => {
    expect(service.choices()).toEqual([]);
    expect(service.needsChoice()).toBeFalse();
  });

  it('runs the page action directly without a takeover', () => {
    service.set(page);
    expect(service.choices()).toEqual([page]);
    expect(service.needsChoice()).toBeFalse();
  });

  it('runs the takeover directly on a page with nothing to add', () => {
    service.setTakeover(trip);
    expect(service.choices()).toEqual([trip]);
    expect(service.needsChoice()).toBeFalse();
  });

  it('asks, takeover first, when both exist', () => {
    service.set(page);
    service.setTakeover(trip);
    expect(service.choices()).toEqual([trip, page]);
    expect(service.needsChoice()).toBeTrue();
  });

  it('stops asking once the takeover ends or the page is left', () => {
    service.set(page);
    service.setTakeover(trip);
    service.setTakeover(null);
    expect(service.choices()).toEqual([page]);
    service.setTakeover(trip);
    service.clear();
    expect(service.choices()).toEqual([trip]);
    expect(service.needsChoice()).toBeFalse();
  });
});
